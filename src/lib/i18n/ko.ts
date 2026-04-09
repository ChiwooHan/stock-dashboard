/**
 * Korean UI labels — single source of truth for all Korean text in the app.
 * Import as: import { KO } from '@/lib/i18n/ko';
 */
export const KO = {
  app: {
    title:        'StockPulse',
    subtitle:     '주식 발굴 레이더',
    live:         '실시간',
    marketOpen:   '시장 개장',
    marketClosed: '시장 마감',
  },

  mode: {
    popular:   '인기 종목',
    discovery: '발굴 종목',
  },

  sort: {
    label:          '정렬 기준',
    trafficScore:   '트래픽',
    discoveryScore: '발굴 점수',
    mentionSurge:   '언급 증가율',
    volumeSpike:    '상대 거래량',
    newsSurge:      '뉴스 증가율',
    priceMove:      '가격변동',
  },

  filter: {
    cap: {
      all:   '전체 시총',
      large: '대형주',
      mid:   '중형주',
      small: '소형주',
      micro: '초소형주',
    },
    sentiment: {
      all:     '전체 심리',
      bullish: '강세',
      bearish: '약세',
      neutral: '중립',
    },
    sector: {
      all: '전체 섹터',
    },
    excludeLargeCap: '대형주 제외',
    signalsOnly:     '신호 종목만',
  },

  columns: {
    rank:           '순위',
    change:         '변화',
    ticker:         '티커',
    score:          '점수',
    discoveryScore: '발굴점수',
    relVolume:      '상대거래량',
    mentionSurge:   '언급급증',
    priceChange:    '가격변동',
  },

  sections: {
    trafficScore:     '트래픽 점수',
    factorBreakdown:  '요인 분석',
    marketSentiment:  '시장 심리',
    discoveryScore:   '발굴 점수',
    discoveryFactors: '발굴 요인',
    whyTrending:      '주목 이유',
    recentNews:       '최근 뉴스',
    about:            '기업 소개',
    keyStats:         '주요 지표',
    activityLevel:    '활동 수준',
    signals:          '신호',
  },

  scoreLabel: {
    veryHigh: '매우 높음',
    high:     '높음',
    moderate: '보통',
    low:      '낮음',
    minimal:  '최소',
  },

  factors: {
    trending:  '트렌딩',
    social:    '소셜 버즈',
    news:      '뉴스 흐름',
    sentiment: '심리',
    volume:    '거래량 급등',
    momentum:  '모멘텀',
  },

  discoveryFactors: {
    mentionSurge: '언급 급증',
    volumeSurge:  '거래량 급증',
    newsSurge:    '뉴스 급증',
    sizeBonus:    '규모 보너스',
    novelty:      '신규성',
  },

  signals: {
    newSpike:          '신규 급등 관심',
    volumeSpike:       '거래량 급증',
    newsFlood:         '뉴스 과부하',
    smallCapAttention: '소형주 주목',
    shortSqueeze:      '공매도 스퀴즈',
    momentumBreak:     '모멘텀 돌파',
  },

  stats: {
    pe:          'P/E 비율',
    beta:        '베타',
    shortFloat:  '공매도 비율',
    relVolume:   '상대 거래량',
    news24h:     '24h 뉴스',
    sectorRank:  '섹터 순위',
    marketCap:   '시가총액',
    volume:      '거래량',
    avgVolume:   '평균 거래량',
    high52w:     '52주 고점',
    low52w:      '52주 저점',
  },

  misc: {
    mentions:      '언급',
    vsAvg:         '7일 평균 대비',
    rankStable:    '순위 안정',
    noStock:       '종목 미선택',
    noMatch:       '필터 조건에 맞는 종목 없음',
    adjustFilters: '섹터, 시총, 심리를 조정해보세요',
    selectStock:   '종목을 선택하면 상세 정보를 볼 수 있습니다',
    search:        '티커 또는 회사명 검색…',
    langToggle:    'English',
    rankUp:        '순위 상승',
    rankDown:      '순위 하락',
    backToList:    '목록으로',
    moreFilters:   '필터',
  },
} as const;

export type KOType = typeof KO;
