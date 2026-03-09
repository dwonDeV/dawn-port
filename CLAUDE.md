# Dawn-Port

매일 아침 등록된 키워드 기반으로 최신 뉴스를 수집하고, AI가 투자 분석 및 포트폴리오 추천을 생성해 텔레그램으로 발송하는 서비스.

## 기술 스택

| 항목 | 기술 |
|---|---|
| 프레임워크 | NestJS |
| 데이터베이스 | MySQL + Prisma ORM |
| 뉴스 수집 | NewsAPI (newsapi.org) |
| AI 분석 | Ollama (qwen3:8b, 로컬) |
| 텔레그램 | node-telegram-bot-api (polling 방식) |
| 스케줄러 | @nestjs/schedule |

## 프로젝트 구조

```
dawn-port/
├── prisma/
│   ├── schema.prisma           # DB 스키마 정의
│   └── migrations/             # 마이그레이션 파일
├── src/
│   ├── main.ts                 # 앱 진입점 (포트 3000, global prefix /api)
│   ├── app.module.ts           # 루트 모듈
│   ├── prisma/
│   │   ├── prisma.module.ts    # Global 모듈
│   │   └── prisma.service.ts   # PrismaClient 래퍼
│   ├── keywords/               # 키워드 CRUD
│   │   ├── dto/create-keyword.dto.ts
│   │   ├── keywords.controller.ts
│   │   ├── keywords.service.ts
│   │   └── keywords.module.ts
│   ├── news/                   # 뉴스 수집 (NewsAPI)
│   │   ├── news.service.ts
│   │   └── news.module.ts
│   ├── portfolio/              # AI 투자 분석 (Ollama)
│   │   ├── portfolio.service.ts
│   │   └── portfolio.module.ts
│   ├── telegram/               # 텔레그램 봇 (polling + 인라인 버튼)
│   │   ├── telegram.service.ts
│   │   └── telegram.module.ts
│   └── scheduler/              # 스케줄러 + 수동 실행 API
│       ├── scheduler.service.ts
│       ├── scheduler.controller.ts
│       └── scheduler.module.ts
├── .env                        # 환경변수 (gitignore 처리됨)
├── .env.example                # 환경변수 템플릿
└── nest-cli.json
```

## 데이터베이스 스키마

### Keyword
키워드 관리 테이블.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | INT PK | 자동 증가 |
| name | VARCHAR(191) UNIQUE | 키워드명 |
| active | BOOLEAN | 활성 여부 (기본값 true) |
| createdAt | DATETIME | 생성일 |
| updatedAt | DATETIME | 수정일 |

### NewsItem
수집된 뉴스 캐시 테이블.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | INT PK | 자동 증가 |
| title | VARCHAR(500) | 기사 제목 |
| description | TEXT | 기사 요약 |
| url | VARCHAR(500) | 기사 URL |
| source | VARCHAR(191) | 출처 이름 |
| author | VARCHAR(191) | 작성자 |
| publishedAt | DATETIME | 발행일 |
| keyword | VARCHAR(191) | 수집에 사용된 키워드 |
| createdAt | DATETIME | 저장일 |

- `@@unique([url, keyword])` — 동일 키워드로 중복 저장 방지
- `@@index([keyword])`, `@@index([createdAt])` — 조회 성능

> MySQL utf8mb4 인덱스 제한(3072 bytes) 주의: url은 반드시 VARCHAR(500) 이하 유지

### DailyReport
발송 이력 테이블.

| 컬럼 | 타입 | 설명 |
|---|---|---|
| id | INT PK | 자동 증가 |
| keywords | TEXT | 사용된 키워드 목록 |
| newsCount | INT | 수집된 뉴스 수 |
| summary | LONGTEXT | AI 생성 투자 분석 전문 |
| sentAt | DATETIME | 발송일 |

## 환경변수 (.env)

```
DATABASE_URL="mysql://user:password@localhost:3306/dawn_port"

NEWS_API_KEY=                  # newsapi.org 무료 발급
TELEGRAM_BOT_TOKEN=            # @BotFather 에서 발급
TELEGRAM_CHAT_ID=              # @userinfobot 으로 확인

OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=qwen3:8b

PORT=3000
```

## REST API

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | /api/keywords | 키워드 전체 목록 |
| POST | /api/keywords | 키워드 추가 `{ "name": "삼성전자" }` |
| PATCH | /api/keywords/:id/toggle | 활성/비활성 토글 |
| DELETE | /api/keywords/:id | 키워드 삭제 |
| POST | /api/briefing/run | 브리핑 즉시 실행 |

## 텔레그램 봇 조작

서버 시작 시 인라인 버튼 메뉴가 자동 발송됨. `/start` 으로 언제든 재호출 가능.

```
메인 메뉴
├── 📋 키워드 목록
│   ├── [✅/⏸ 키워드명] → 클릭 시 활성/비활성 토글
│   ├── [🗑 삭제] → 삭제 확인 → 삭제
│   └── [➕ 키워드 추가] / [← 뒤로]
├── ➕ 키워드 추가 → 텍스트 입력 대기 → 추가
└── 🚀 브리핑 지금 실행 → 실행 확인 → 브리핑 시작
```

보안: `TELEGRAM_CHAT_ID`에 등록된 채팅에서만 동작.

## 브리핑 실행 흐름

```
스케줄러 (매일 07:00 KST = UTC 22:00)
  │
  ├─ 1. 활성 키워드 조회 (Keyword.active = true)
  ├─ 2. NewsAPI로 키워드 전체를 OR로 합쳐 단일 조회 (한국어 우선, 없으면 영어)
  │      popularity 순 상위 5건만 선택, DB에 upsert 저장
  ├─ 3. Ollama(qwen3:8b)로 투자 분석 생성
  │      - 시장 동향 요약
  │      - 단기/중기/장기 투자 전략
  │      - 리스크 요인
  ├─ 4. 텔레그램으로 결과 발송 (4000자 초과 시 분할)
  └─ 5. DailyReport DB에 이력 저장
```

## 개발 명령어

```bash
npm run start:dev          # 개발 서버 (watch 모드)
npm run build              # 빌드
npm run start:prod         # 프로덕션 실행

npx prisma migrate dev     # 마이그레이션 실행
npx prisma studio          # DB GUI
npx prisma generate        # 클라이언트 재생성
```

## 의존성 관계 및 주의사항

- `TelegramModule` ↔ `SchedulerModule` 은 순환 의존성 존재
  → `forwardRef()` 로 해결. 수정 시 양쪽 모두 확인 필요
- `SchedulerService.executeBriefing()` 은 스케줄러와 텔레그램 버튼 양쪽에서 호출됨
- `PrismaModule` 은 `@Global()` 로 선언되어 별도 import 없이 전체에서 사용 가능
