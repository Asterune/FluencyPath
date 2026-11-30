#!/usr/bin/env bash
#
# FluencyPulse (FluencyPath) 一键部署脚本
#
# 用法：
#   bash deploy/deploy.sh                     # 部署到 154.219.111.22:/opt/fluencypath
#   bash deploy/deploy.sh --with-ssl          # 首次申请 HTTPS 证书
#   DOMAIN=fluency.example.com bash deploy/deploy.sh
#
set -euo pipefail

SERVER="${SERVER:-154.219.111.22}"
SSH_USER="${SSH_USER:-root}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/pte_deploy}"
REMOTE_DIR="${REMOTE_DIR:-/opt/fluencypath}"
DOMAIN="${DOMAIN:-fluency.l1uqi.com}"
APP_PORT="${APP_PORT:-3200}"
WITH_SSL=0
SKIP_BUILD=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-ssl) WITH_SSL=1; shift ;;
    --skip-build) SKIP_BUILD=1; shift ;;
    -s|--server) SERVER="$2"; shift 2 ;;
    -k|--key) SSH_KEY="$2"; shift 2 ;;
    --domain) DOMAIN="$2"; shift 2 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "未知参数：$1"; exit 1 ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SSH=(ssh -i "$SSH_KEY" -o BatchMode=yes -o ConnectTimeout=10 "$SSH_USER@$SERVER")

echo "==> 1/6 同步代码到 ${SSH_USER}@${SERVER}:${REMOTE_DIR}"
"${SSH[@]}" "mkdir -p ${REMOTE_DIR}"
rsync -az --delete -e "ssh -i ${SSH_KEY} -o BatchMode=yes -o ConnectTimeout=10" \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude 'dist/' \
  --exclude '/data/' \
  --exclude 'design/' \
  --exclude '.env' \
  --exclude '.DS_Store' \
  "$ROOT_DIR/" "${SSH_USER}@${SERVER}:${REMOTE_DIR}/"

echo "==> 2/6 安装依赖"
if [[ "$SKIP_BUILD" -eq 0 ]]; then
  "${SSH[@]}" "cd ${REMOTE_DIR} && npm install --legacy-peer-deps --no-audit --no-fund"
fi

echo "==> 3/6 构建前端"
if [[ "$SKIP_BUILD" -eq 0 ]]; then
  "${SSH[@]}" "cd ${REMOTE_DIR} && npm run build"
fi

echo "==> 4/6 安装 systemd 服务"
"${SSH[@]}" "install -m 0644 ${REMOTE_DIR}/deploy/fluencypath.service /etc/systemd/system/fluencypath.service \
  && systemctl daemon-reload \
  && systemctl enable fluencypath.service >/dev/null \
  && systemctl restart fluencypath.service"

HAS_CERT="$("${SSH[@]}" "test -f /etc/letsencrypt/live/${DOMAIN}/fullchain.pem && echo yes || echo no")"
if [[ "$HAS_CERT" == "yes" ]]; then
  NGINX_TEMPLATE="nginx-ssl.conf"
else
  NGINX_TEMPLATE="nginx.conf"
fi

echo "==> 5/6 配置 nginx（${DOMAIN} -> 127.0.0.1:${APP_PORT}，${NGINX_TEMPLATE}）"
"${SSH[@]}" "sed -e 's/__DOMAIN__/${DOMAIN}/g' -e 's/__PORT__/${APP_PORT}/g' \
    ${REMOTE_DIR}/deploy/${NGINX_TEMPLATE} > /etc/nginx/sites-available/${DOMAIN}.conf \
  && ln -sf /etc/nginx/sites-available/${DOMAIN}.conf /etc/nginx/sites-enabled/${DOMAIN}.conf \
  && nginx -t && systemctl reload nginx"

if [[ "$WITH_SSL" -eq 1 && "$HAS_CERT" != "yes" ]]; then
  echo "==> 5b/6 申请 HTTPS 证书"
  "${SSH[@]}" "certbot --nginx -d ${DOMAIN} --non-interactive --agree-tos --redirect || \
    certbot --nginx -d ${DOMAIN} --register-unsafely-without-email --agree-tos --redirect"
elif [[ "$HAS_CERT" == "yes" ]]; then
  echo "==> 5b/6 已检测到 Let's Encrypt 证书，跳过重复申请"
fi

echo "==> 6/6 健康检查"
"${SSH[@]}" "sleep 2; systemctl is-active fluencypath.service; \
  curl -sf -o /dev/null -w 'local /api/ai/status -> HTTP %{http_code}\\n' http://127.0.0.1:${APP_PORT}/api/ai/status; \
  curl -sf -o /dev/null -w 'nginx (Host ${DOMAIN}) -> HTTP %{http_code}\\n' -H 'Host: ${DOMAIN}' http://127.0.0.1/ || true"

echo "完成。"
if [[ "$WITH_SSL" -eq 1 || "$HAS_CERT" == "yes" ]]; then
  echo "访问：https://${DOMAIN}"
else
  echo "访问：http://${SERVER}:${APP_PORT}（域名 ${DOMAIN} 需 DNS 指向本机后再执行 --with-ssl）"
fi
