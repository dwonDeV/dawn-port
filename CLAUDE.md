# Dawn-Port

매일 아침 등록된 키워드 기반으로 최신 뉴스를 수집하고, AI가 투자 분석 및 포트폴리오 추천을 생성해 텔레그램으로 발송하는 서비스.

## 기술 스택

| 항목 | 기술 |
|---|---|
| 프레임워크 | NestJS |
| 데이터베이스 | SQLite + Prisma ORM |
| 뉴스 수집 | NewsAPI (newsapi.org) |
| AI 분석 | Ollama (qwen3:8b, 로컬) |
| 텔레그램 | node-telegram-bot-api (polling 방식) |
| 스케줄러 | @nestjs/schedule |

## 프로젝트 구조

```
dawn-port/
├── prisma/
│   ├── schema.prisma           # DB 스키마 (SQLite)
│   ├── migrations/             # 마이그레이션 파일 (커밋됨)
│   └── dev.db                  # SQLite DB 파일 (gitignore)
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
├── .env                        # 환경변수 (gitignore)
├── .env.example                # 환경변수 템플릿
├── nest-cli.json
├── package.json
└── tsconfig.json
```

## 데이터베이스 스키마

SQLite 파일 기반 (`prisma/dev.db`). 별도 DB 서버 불필요.

### Keyword

| 컬럼 | 설명 |
|---|---|
| id | PK, 자동 증가 |
| name | 키워드명 (unique) |
| active | 활성 여부 (기본값 true) |
| createdAt / updatedAt | 타임스탬프 |

### NewsItem

| 컬럼 | 설명 |
|---|---|
| id | PK, 자동 증가 |
| title | 기사 제목 |
| description | 기사 요약 |
| url | 기사 URL |
| source / author | 출처, 작성자 |
| publishedAt | 발행일 |
| keyword | 수집에 사용된 키워드 (OR 합산 쿼리 문자열) |
| createdAt | 저장일 |

- `@@unique([url, keyword])` — 중복 저장 방지
- `@@index([keyword])`, `@@index([createdAt])` — 조회 성능

### DailyReport

| 컬럼 | 설명 |
|---|---|
| id | PK, 자동 증가 |
| keywords | 사용된 키워드 목록 (쉼표 구분) |
| newsCount | 수집된 뉴스 수 |
| summary | AI 생성 투자 분석 전문 |
| sentAt | 발송일 |

## 환경변수

```
DATABASE_URL="file:./dev.db"
NEWS_API_KEY=                  # newsapi.org 무료 발급
TELEGRAM_BOT_TOKEN=            # @BotFather 에서 발급
TELEGRAM_CHAT_ID=              # getUpdates API로 확인
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=qwen3:8b
PORT=3000
```

## REST API

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | /api/keywords | 키워드 전체 목록 |
| POST | /api/keywords | 키워드 추가 `{ "name": "..." }` |
| PATCH | /api/keywords/:id/toggle | 활성/비활성 토글 |
| DELETE | /api/keywords/:id | 키워드 삭제 |
| POST | /api/briefing/run | 브리핑 즉시 실행 |

## 텔레그램 버튼 흐름

서버 시작 시 버튼 자동 발송. `/start` 로 언제든 재호출.

```
메인 메뉴
├── 📋 키워드 목록
│   ├── [✅/⏸ 키워드명] — 클릭 시 활성/비활성 토글
│   ├── [🗑 삭제] — 확인 후 삭제
│   └── [➕ 추가] / [← 뒤로]
├── ➕ 키워드 추가 — 텍스트 입력 대기 후 추가
└── 🚀 브리핑 지금 실행 — 확인 후 실행
```

보안: `TELEGRAM_CHAT_ID` 에 등록된 채팅에서만 동작.

## 브리핑 실행 흐름

```
스케줄러 (매일 07:00 KST = UTC 22:00)
  ├─ 1. 활성 키워드 조회 (Keyword.active = true)
  ├─ 2. 키워드 전체를 OR로 합쳐 NewsAPI 단일 요청
  │      한국어 우선 → 없으면 영어 / popularity 순 TOP 5
  ├─ 3. Ollama로 투자 분석 생성 (일반 텍스트, 마크다운 금지)
  ├─ 4. 텔레그램으로 발송 (4000자 초과 시 분할)
  └─ 5. DailyReport DB 저장
```

## 개발 명령어

```bash
npm run start:dev          # 개발 서버 (watch 모드)
npm run build              # 빌드
npm run start:prod         # 프로덕션 실행

npx prisma migrate deploy  # 마이그레이션 적용
npx prisma studio          # DB GUI
npx prisma generate        # 클라이언트 재생성
```

## 의존성 주의사항

- `TelegramModule` ↔ `SchedulerModule` 순환 의존성 → `forwardRef()` 로 해결
  수정 시 양쪽 module/service 모두 확인 필요
- `PrismaModule` 은 `@Global()` 로 선언 — 전체에서 별도 import 없이 사용 가능
- `SchedulerService.executeBriefing()` 은 크론과 텔레그램 버튼 양쪽에서 호출됨
