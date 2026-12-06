const BAP_TOPICS = ['社会', '科技', '环境', '教育', '商业', '文化', '心理', '健康'];

const BAP_SEED_DATA = {
  materials: [
    {
      id: 'm-quiet-power',
      title: 'The quiet power of doing nothing',
      source: 'The Atlantic · Life',
      topic: '心理',
      mediaType: '外刊',
      completed: true,
      accent: '#405a8c',
      cover: '',
      summary: '当“忙碌”被当成价值证明，留白反而成为恢复注意力与创造力的方式。',
      phrases: [
        { en: 'a badge of honour', zh: '荣誉象征；值得骄傲的标记', note: '常用来描述被社会过度推崇的状态' },
        { en: 'constant connectivity', zh: '时刻在线', note: '科技生活类高频名词短语' },
        { en: 'make room for', zh: '为……留出空间', note: '比 leave space for 更自然' },
        { en: 'at the expense of', zh: '以牺牲……为代价', note: '写利弊段非常好用' }
      ],
      sentences: [
        { en: 'Rest is not the absence of ambition; it is the condition that makes sustained ambition possible.', zh: '休息并非缺乏野心，而是让持久的野心成为可能的前提。', note: '分号结构 + not...; it is...，适合写观点对比' },
        { en: 'A culture that rewards constant motion quietly teaches people to confuse being busy with being valuable.', zh: '一种奖励不停运转的文化，会悄悄教会人们把忙碌等同于价值。', note: 'reward + teach people to confuse A with B 的链式和表达' }
      ],
      created: '2026-11-28T09:20:00'
    },
    {
      id: 'm-green-cities',
      title: 'Why cities need more green space',
      source: 'The Guardian · Cities',
      topic: '环境',
      mediaType: '外刊',
      completed: false,
      accent: '#36766a',
      cover: '',
      summary: '城市绿地不只是装饰，它关乎公共健康、社会公平与气候韧性。',
      phrases: [
        { en: 'green infrastructure', zh: '绿色基础设施', note: '环境类作文核心词' },
        { en: 'a pressing priority', zh: '紧迫的优先事项', note: '替换 important 的升级表达' },
        { en: 'uneven access to', zh: '对……的获取不均衡', note: '适合讨论公共资源分配' },
        { en: 'cool the urban landscape', zh: '为城市景观降温', note: '具体化 environmental benefits' }
      ],
      sentences: [
        { en: 'Parks should be treated as essential public infrastructure, not as decorative extras that disappear first when budgets tighten.', zh: '公园应被视为必要的公共基础设施，而不是预算收紧时最先消失的装饰性附加物。', note: 'not as...that... 可用于写反对观点' },
        { en: 'The benefits of urban greenery extend far beyond aesthetics, reaching public health, social cohesion and climate resilience.', zh: '城市绿化的益处远不止美观，还延伸至公共健康、社会凝聚力与气候韧性。', note: 'extend far beyond + A, B and C 的递进列举' }
      ],
      created: '2026-11-30T14:10:00'
    },
    {
      id: 'm-slow-productivity',
      title: 'The case for slow productivity',
      source: 'The New Yorker · Work',
      topic: '商业',
      mediaType: '外刊',
      completed: false,
      accent: '#8a6635',
      cover: '',
      summary: '真正可持续的高产出，往往来自更少的并行任务与更长的专注周期。',
      phrases: [
        { en: 'sustainable output', zh: '可持续的产出', note: '工作类话题实用名词' },
        { en: 'context switching', zh: '上下文切换', note: '科技与工作效率话题高频词' },
        { en: 'do fewer things better', zh: '用更少的事做得更好', note: '简洁有力的观点句' },
        { en: 'a false proxy for', zh: '对……的错误替代指标', note: '可替换 misleading measure' }
      ],
      sentences: [
        { en: 'Visibility has become a false proxy for contribution, rewarding those who are always online rather than those who think deeply.', zh: '可见度已成为贡献的错误替代指标，奖赏的是永远在线的人，而非深度思考的人。', note: 'rather than 结构制造对比' },
        { en: 'When organisations measure presence instead of progress, they inevitably train employees to perform busyness.', zh: '当组织衡量的是在场而非进展时，它们不可避免地训练员工表演忙碌。', note: 'measure A instead of B + train sb to do' }
      ],
      created: '2026-12-01T10:05:00'
    },
    {
      id: 'm-listening-podcast',
      title: 'What podcasts teach us about listening',
      source: 'NPR · Audio Culture',
      topic: '文化',
      mediaType: '播客',
      completed: true,
      accent: '#6b4a80',
      cover: '',
      summary: '播客的流行说明，深度倾听仍是一种稀缺而珍贵的公共能力。',
      phrases: [
        { en: 'active listening', zh: '主动倾听', note: '教育、沟通类话题常用' },
        { en: 'a fragmented attention span', zh: '碎片化的注意力', note: '科技与社会话题都可套用' },
        { en: 'intimate storytelling', zh: '亲密化的叙事', note: '媒体类话题表达' },
        { en: 'sit with an idea', zh: '认真琢磨一个观点', note: '比 think about 更有画面感' }
      ],
      sentences: [
        { en: 'Good listening is not a passive act; it requires the patience to sit with an idea before responding to it.', zh: '好的倾听不是被动行为；它需要在回应之前耐心地与一个想法相处。', note: 'not...; it requires... 的定义式写法' },
        { en: 'The intimacy of audio storytelling explains why millions still choose to spend an hour with a voice rather than a headline.', zh: '音频叙事的亲密感，解释了为何数百万人仍愿意花一小时陪伴一个声音，而不是浏览标题。', note: 'explain why + rather than 结构' }
      ],
      created: '2026-12-02T16:40:00'
    },
    {
      id: 'm-attention-economy',
      title: 'The economics of attention',
      source: 'The Economist · Technology',
      topic: '科技',
      mediaType: '外刊',
      completed: false,
      accent: '#a04a4a',
      cover: '',
      summary: '当注意力成为稀缺资源，平台竞争的本质也在悄悄改变。',
      phrases: [
        { en: 'a scarce resource', zh: '稀缺资源', note: '经济类论证常用名词' },
        { en: 'algorithmic recommendations', zh: '算法推荐', note: '科技话题必备搭配' },
        { en: 'nudge users towards', zh: '引导用户趋向', note: '比 force 更准确的温和表达' },
        { en: 'at stake', zh: '处于风险中；利害攸关', note: '写结尾段很有分量' }
      ],
      sentences: [
        { en: 'What is at stake is not merely screen time, but the ability to choose what deserves our attention.', zh: '真正处于风险中的并非只是屏幕使用时间，而是我们选择何者值得关注的能力。', note: 'What is at stake is not merely...but... 强调句' },
        { en: 'Platforms do not simply deliver content; they shape the conditions under which people form opinions.', zh: '平台并非只是投递内容；它们塑造了人们形成观点的条件。', note: 'under which 定语从句，提升句式密度' }
      ],
      created: '2026-12-03T11:15:00'
    },
    {
      id: 'm-education-ai',
      title: 'What AI changes about learning',
      source: 'The Atlantic · Education',
      topic: '教育',
      mediaType: '外刊',
      completed: false,
      accent: '#3f6f9d',
      cover: '',
      summary: 'AI 进入课堂后，教育更该重新思考“学会”究竟意味着什么。',
      phrases: [
        { en: 'intellectual honesty', zh: '学术诚信；智识诚实', note: '教育类话题高级表达' },
        { en: 'outsource thinking to', zh: '把思考外包给', note: '批判 AI 依赖的精准动词' },
        { en: 'a level playing field', zh: '公平的竞争环境', note: '讨论教育公平很好用' },
        { en: 'assess understanding', zh: '评估理解程度', note: '替换 test knowledge' }
      ],
      sentences: [
        { en: 'If schools continue to assess memorisation, students will have every reason to outsource thinking to machines.', zh: '如果学校继续评估记忆能力，学生就完全有理由把思考外包给机器。', note: 'If...will have every reason to... 逻辑清晰' },
        { en: 'The real question is not whether AI belongs in the classroom, but what kind of learning we want it to protect.', zh: '真正的问题不是 AI 是否属于课堂，而是我们希望它保护哪一种学习。', note: 'not whether...but what... 的经典论证结构' }
      ],
      created: '2026-12-04T15:30:00'
    }
  ],
  practices: [
    {
      id: 'p-commute',
      topic: '社会',
      zh: '通勤时间不该被看作一天的损耗，而应被视为少数能完全属于自己的时间。',
      en: 'Commuting should not be dismissed as a daily loss but recognised as one of the few stretches of time that belong entirely to us.',
      keywords: ['be dismissed as', 'be recognised as', 'belong entirely to'],
      hint: '“不该被看作……而应被视为……”可用 not be dismissed as but be recognised as。',
      note: 'stretches of time 比 time 更具体地表达“一段时间”。',
      mastered: false,
      rating: '',
      created: '2026-12-01T10:20:00'
    }
  ],
  reviews: [
    {
      id: 'r-rest',
      topic: '心理',
      mine: 'Rest is not lack of ambition. It can make people work harder for a long time.',
      polished: 'Rest is not the absence of ambition; it is the condition that makes sustained effort possible.',
      note: '把两个简单句合并为分号结构；sustained effort 替换 work harder for a long time。',
      created: '2026-11-28T10:05:00'
    },
    {
      id: 'r-parks',
      topic: '环境',
      mine: 'Parks are very important for cities and they can help people keep healthy.',
      polished: 'Parks are essential urban infrastructure, improving public health while strengthening social cohesion.',
      note: '用 essential urban infrastructure 提升判断力；现在分词结构承接功能。',
      created: '2026-11-30T15:00:00'
    },
    {
      id: 'r-ai',
      topic: '教育',
      mine: 'We should not use AI to finish homework because it is not good for thinking.',
      polished: 'Students should use AI as a thinking partner rather than a substitute for their own judgement.',
      note: '把否定祈使改为肯定建议；thinking partner 与 substitute 形成漂亮对比。',
      created: '2026-12-04T16:10:00'
    }
  ]
};
