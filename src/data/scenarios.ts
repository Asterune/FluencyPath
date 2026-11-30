import type {CEFRLevel, Scenario, ScenarioCategory, VocabCard} from '../types';

export const HERO_IMAGE =
  '/src/assets/images/hero_studio_conversation_1795876775297.jpg';

export const COACH_MASCOT_IMAGE =
  '/src/assets/images/coach_mascot_stitch.png';

export const CATEGORY_IMAGES: Record<ScenarioCategory, string> = {
  daily: '/src/assets/images/scenario_daily_life_1795876776244.jpg',
  workplace: '/src/assets/images/scenario_workplace_1795876777124.jpg',
  travel: '/src/assets/images/scenario_travel_social_1795876778332.jpg',
};

export const CATEGORY_META: Record<
  ScenarioCategory,
  {label: string; englishLabel: string; summary: string}
> = {
  daily: {
    label: '日常生活',
    englishLabel: 'Daily Life',
    summary: '咖啡点单、邻里寒暄、租房沟通、餐厅与看诊等高频生活表达',
  },
  workplace: {
    label: '职场商务',
    englishLabel: 'Workplace',
    summary: '英文站会汇报、项目排期对齐、求职面试、跨团队协商与谈判',
  },
  travel: {
    label: '出行社交',
    englishLabel: 'Travel & Social',
    summary: '国际机场海关、精品酒店入住、海外聚会破冰与深度交流',
  },
};

export const CEFR_LEVELS: Record<
  CEFRLevel,
  {
    code: CEFRLevel;
    labelZh: string;
    subtitleZh: string;
    speechPace: string;
    promptGuidance: string;
    scoreRange: string;
  }
> = {
  A1: {
    code: 'A1',
    labelZh: '入门启蒙',
    subtitleZh: '简短句型与核心高频词，慢速清晰表达',
    speechPace: '慢速清晰',
    promptGuidance:
      'Use very simple A1 English (short 6-12 word sentences, present/basic past tense, everyday high-frequency words). Ask one clear question at a time.',
    scoreRange: '0–45',
  },
  A2: {
    code: 'A2',
    labelZh: '基础交流',
    subtitleZh: '完成常见生活问答与简单观点描述',
    speechPace: '偏慢自然',
    promptGuidance:
      'Use clear A2 English (simple compound sentences, common phrasal verbs, clear transitions). Keep replies concise (2-3 sentences).',
    scoreRange: '46–62',
  },
  B1: {
    code: 'B1',
    labelZh: '独立进阶',
    subtitleZh: '流畅处理职场与生活突发状况并阐述理由',
    speechPace: '正常语速',
    promptGuidance:
      'Use natural B1 English with practical idioms, polite hedging, and follow-up questions that invite reasons and examples.',
    scoreRange: '63–76',
  },
  B2: {
    code: 'B2',
    labelZh: '职场流利',
    subtitleZh: '自信展开逻辑论证、会议讨论与细致协商',
    speechPace: '地道常速',
    promptGuidance:
      'Use fluent B2 English with nuanced workplace/social collocations, subtle persuasion, and natural conversational flow.',
    scoreRange: '77–89',
  },
  C1: {
    code: 'C1',
    labelZh: '母语级精通',
    subtitleZh: '精准把控语气修辞、高阶隐喻与复杂思辨',
    speechPace: '母语语速',
    promptGuidance:
      'Use sophisticated C1 English with idiomatic precision, diplomatic nuance, and challenging open-ended dialogue.',
    scoreRange: '90–100',
  },
};

export const LEVEL_ORDER: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const SCENARIOS: Scenario[] = [
  {
    id: 'daily-cafe',
    title: '精品咖啡馆点单与风味聊聊',
    englishTitle: 'Specialty Cafe Order & Small Talk',
    category: 'daily',
    categoryLabel: '日常生活',
    role: '咖啡店顾客',
    aiPersona: 'Leo, a friendly barista at a sunlit neighborhood specialty cafe in Melbourne',
    description: '练习自定义饮品偏好、询问手冲豆风味，并与咖啡师自然寒暄。',
    openingPrompt:
      'Morning! Welcome in. Are you going for your usual today, or would you like to try our new Ethiopian pour-over?',
    recommendedLevels: ['A1', 'A2', 'B1'],
    durationMinutes: 5,
    image: CATEGORY_IMAGES.daily,
    objectives: ['表达饮品定制偏好（少冰、燕麦奶等）', '自然回应日常寒暄', '使用礼貌点单句式'],
  },
  {
    id: 'daily-apartment',
    title: '租房看房与水电维修沟通',
    englishTitle: 'Apartment Viewing & Maintenance Request',
    category: 'daily',
    categoryLabel: '日常生活',
    role: '租客',
    aiPersona: 'Hannah, a responsive property manager handling apartment questions and repairs',
    description: '清晰描述家中设施问题、确认上门维修时间，并讨论租约细节。',
    openingPrompt:
      "Hi there! Thanks for calling the leasing office. I heard you wanted to check on something in your apartment—what's going on?",
    recommendedLevels: ['A2', 'B1', 'B2'],
    durationMinutes: 6,
    image: '/src/assets/images/scenario_apartment_living_1796002670182.jpg',
    objectives: ['准确描述故障现象', '协商具体的预约时间窗口', '确认费用归属与后续跟进'],
  },
  {
    id: 'daily-dining',
    title: '餐厅点餐与饮食过敏沟通',
    englishTitle: 'Dining Out & Dietary Preferences',
    category: 'daily',
    categoryLabel: '日常生活',
    role: '用餐客人',
    aiPersona: 'Maya, an attentive server at a contemporary bistro',
    description: '询问招牌菜配料、说明忌口与过敏需求，并礼貌提出加菜或结账。',
    openingPrompt:
      "Good evening! Have you had a chance to look over the menu, or can I walk you through tonight's specials?",
    recommendedLevels: ['A1', 'A2', 'B1'],
    durationMinutes: 5,
    image: '/src/assets/images/scenario_bistro_dining_1796002671786.jpg',
    objectives: ['询问推荐菜品与做法', '清晰说明忌口/过敏需求', '自然礼貌地提出请求'],
  },
  {
    id: 'work-standup',
    title: '每日英文站会进度汇报',
    englishTitle: 'Daily Engineering & Product Standup',
    category: 'workplace',
    categoryLabel: '职场商务',
    role: '核心团队成员',
    aiPersona: 'David, an engineering lead running a crisp 15-minute morning standup with a distributed team',
    description: '用简洁结构化的英语汇报昨日进展、今日计划与当前阻塞项（Blockers）。',
    openingPrompt:
      "Morning everyone! Let's keep today's standup quick. Could you share your update—what wrapped up yesterday, what's on your plate today, and any blockers?",
    recommendedLevels: ['A2', 'B1', 'B2'],
    durationMinutes: 6,
    image: '/src/assets/images/scenario_stitch_extra.png',
    objectives: ['清晰区分已完成与进行中任务', '精准表达阻塞原因与求助对象', '使用地道职场短语（on track / unblock）'],
  },
  {
    id: 'work-interview',
    title: '英文行为面试（STAR 法则）',
    englishTitle: 'Behavioral Job Interview',
    category: 'workplace',
    categoryLabel: '职场商务',
    role: '求职候选人',
    aiPersona: 'Rachel, a senior hiring manager interviewing a candidate for an international product role',
    description: '用结构化叙事讲述解决棘手项目难题的经历，从容应对追问。',
    openingPrompt:
      "Thanks for making time today. I'd love to start with a real example—tell me about a time you had to align stakeholders with conflicting priorities.",
    recommendedLevels: ['B1', 'B2', 'C1'],
    durationMinutes: 8,
    image: CATEGORY_IMAGES.workplace,
    objectives: ['用 STAR 结构阐述项目成果', '自然量化个人贡献与影响', '礼貌反问团队目标与岗位期望'],
  },
  {
    id: 'work-negotiation',
    title: '跨国项目排期与资源协商',
    englishTitle: 'Cross-Team Scope & Deadline Alignment',
    category: 'workplace',
    categoryLabel: '职场商务',
    role: '项目负责人',
    aiPersona: 'Marcus, a regional product director pushing for an earlier launch date while balancing quality',
    description: '在坚持质量底线的同时，用得体的英语缓冲措辞争取合理工期与资源支持。',
    openingPrompt:
      "Hey, appreciate you jumping on this call. Leadership is hoping we can pull the Q3 release forward by two weeks—how realistic does that look from your side?",
    recommendedLevels: ['B1', 'B2', 'C1'],
    durationMinutes: 8,
    image: CATEGORY_IMAGES.workplace,
    objectives: ['使用委婉职场措辞提出风险', '给出替代方案（MVP / 分阶段上线）', '清晰敲定下一步 Action Items'],
  },
  {
    id: 'travel-hotel',
    title: '海外精品酒店入住与房间协调',
    englishTitle: 'Boutique Hotel Check-In & Upgrade',
    category: 'travel',
    categoryLabel: '出行社交',
    role: '入住旅客',
    aiPersona: 'Sophie, a polished front-desk concierge at a boutique hotel in London',
    description: '办理入住、沟通安静房型或延迟退房，并咨询周边在地美食推荐。',
    openingPrompt:
      'Good afternoon and welcome to The Atrium! I see your reservation under your name—how was your flight in today?',
    recommendedLevels: ['A1', 'A2', 'B1', 'B2'],
    durationMinutes: 5,
    image: CATEGORY_IMAGES.travel,
    objectives: ['礼貌提出房型偏好或延迟退房', '询问早餐与交通信息', '自然礼貌地致谢与道别'],
  },
  {
    id: 'travel-networking',
    title: '国际科技峰会酒会破冰社交',
    englishTitle: 'Conference Mixer & Casual Networking',
    category: 'travel',
    categoryLabel: '出行社交',
    role: '参会嘉宾',
    aiPersona: 'Alex, a product designer from Toronto attending an international tech conference',
    description: '自然开启陌生人对话、简洁介绍自己的工作方向，并顺畅交换联系方式。',
    openingPrompt:
      "Great keynote, wasn't it? I'm Alex—I flew in from Toronto for the conference. What brought you to this event?",
    recommendedLevels: ['B1', 'B2', 'C1'],
    durationMinutes: 7,
    image: '/src/assets/images/scenario_tech_mixer_1796002671783.jpg',
    objectives: ['用一句话清晰介绍职业背景', '通过延伸提问延续对话', '自然收尾并交换联系方式'],
  },
];

export const STARTER_VOCAB: VocabCard[] = [
  {
    id: 'seed-1',
    word: 'on my plate',
    phonetic: '/ɒn maɪ pleɪt/',
    partOfSpeech: 'idiom',
    meaningZh: '手头正在处理的任务；待办事项',
    exampleEn: "I have two client demos on my plate today, so let's sync tomorrow.",
    exampleZh: '我今天手头有两场客户演示，我们明天同步吧。',
    memoryTip: '想象餐盘里盛满的食物，引申为手头排满的工作任务。',
    level: 'B1',
    category: 'workplace',
    sourceScenario: '每日英文站会进度汇报',
    addedAt: new Date().toISOString(),
    mastery: 'new',
    reviewCount: 0,
    nextReviewAt: new Date().toISOString(),
  },
  {
    id: 'seed-2',
    word: 'pull forward',
    phonetic: '/pʊl ˈfɔːrwərd/',
    partOfSpeech: 'phrasal verb',
    meaningZh: '将日程或截止时间提前',
    exampleEn: 'Can we pull the product launch forward by one week?',
    exampleZh: '我们能把产品发布时间提前一周吗？',
    memoryTip: '和 push back（推迟）正好是一对职场高频反义词组。',
    level: 'B2',
    category: 'workplace',
    sourceScenario: '跨国项目排期与资源协商',
    addedAt: new Date().toISOString(),
    mastery: 'new',
    reviewCount: 0,
    nextReviewAt: new Date().toISOString(),
  },
  {
    id: 'seed-3',
    word: 'oat milk, easy on the ice',
    phonetic: '/oʊt mɪlk, ˈiːzi ɒn ði aɪs/',
    partOfSpeech: 'phrase',
    meaningZh: '换成燕麦奶，少加点冰',
    exampleEn: 'Could I get an iced latte with oat milk, easy on the ice?',
    exampleZh: '请问可以来一杯燕麦奶冰拿铁，少冰吗？',
    memoryTip: '点单时用 "easy on the + 原料" 表示“少放一点某物”，比 "less ice" 更地道。',
    level: 'A2',
    category: 'daily',
    sourceScenario: '精品咖啡馆点单与风味聊聊',
    addedAt: new Date().toISOString(),
    mastery: 'new',
    reviewCount: 0,
    nextReviewAt: new Date().toISOString(),
  },
  {
    id: 'seed-4',
    word: 'walk me through',
    phonetic: '/wɔːk miː θruː/',
    partOfSpeech: 'phrasal verb',
    meaningZh: '带我一步步了解；详细讲解一下',
    exampleEn: 'Could you walk me through how this feature handles offline caching?',
    exampleZh: '你能带我详细了解一下这个功能是如何处理离线缓存的吗？',
    memoryTip: '开会或点餐请对方介绍菜单/流程时，比 "explain to me" 更自然友好。',
    level: 'B1',
    category: 'workplace',
    sourceScenario: '跨国项目排期与资源协商',
    addedAt: new Date().toISOString(),
    mastery: 'new',
    reviewCount: 0,
    nextReviewAt: new Date().toISOString(),
  },
];
