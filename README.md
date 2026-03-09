# 🌅 Dawn-Port

매일 아침, 내가 관심 있는 키워드로 최신 뉴스 TOP 5를 수집하고 로컬 AI가 투자 분석 및 포트폴리오 추천을 생성해 텔레그램으로 자동 발송하는 개인 투자 브리핑 봇입니다.

- 키워드 기반 뉴스 수집 (NewsAPI)
- 로컬 LLM 투자 분석 (Ollama)
- 텔레그램 인라인 버튼으로 모든 조작 가능
- 매일 오전 7시 자동 실행

---

## 목차

1. [요구사항](#요구사항)
2. [사전 준비](#사전-준비)
   - [Telegram 봇 생성](#1-telegram-봇-생성)
   - [NewsAPI 키 발급](#2-newsapi-키-발급)
   - [Ollama 설치 및 모델 다운로드](#3-ollama-설치-및-모델-다운로드)
   - [MySQL 데이터베이스 생성](#4-mysql-데이터베이스-생성)
3. [설치 및 실행](#설치-및-실행)
4. [환경변수 설명](#환경변수-설명)
5. [사용 방법](#사용-방법)
6. [REST API](#rest-api)
7. [브리핑 흐름](#브리핑-흐름)

---

## 요구사항

- Node.js 20 이상
- MySQL 8.0 이상
- [Ollama](https://ollama.com) (로컬 LLM 실행 환경)

---

## 사전 준비

### 1. Telegram 봇 생성

텔레그램에서 봇 토큰과 내 채팅 ID 두 가지를 준비해야 합니다.

**봇 토큰 발급**

1. 텔레그램에서 [@BotFather](https://t.me/BotFather) 를 검색해 대화를 시작합니다.
2. `/newbot` 명령어를 입력합니다.
3. 봇 이름과 username을 입력합니다. (username은 `bot`으로 끝나야 함, 예: `my_dawn_port_bot`)
4. 완료 후 `HTTP API 토큰`이 발급됩니다. 이 값이 `TELEGRAM_BOT_TOKEN` 입니다.

**채팅 ID 확인**

1. 텔레그램에서 [@userinfobot](https://t.me/userinfobot) 을 검색해 `/start` 를 보냅니다.
2. https://api.telegram.org/bot{YOUR_BOT_TOKEN}/getUpdates 를 브라우저에 검색하여 CHAT_ID를 확인합니다.

---

### 2. NewsAPI 키 발급

1. [https://newsapi.org](https://newsapi.org) 에 접속해 회원가입합니다.
2. 로그인 후 대시보드에서 API Key를 확인합니다.
3. 무료 플랜 기준 하루 100회 요청이 가능합니다.

> 무료 플랜은 24시간 이전 뉴스만 조회됩니다. 실시간 뉴스가 필요하면 유료 플랜을 사용하세요.

---

### 3. Ollama 설치 및 모델 다운로드

**macOS / Linux**

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

**Windows**

[https://ollama.com/download](https://ollama.com/download) 에서 설치 파일을 받아 실행합니다.

**모델 다운로드**

```bash
ollama pull qwen3:8b
```

> 다른 모델을 사용하려면 [https://ollama.com/library](https://ollama.com/library) 에서 선택 후 `.env`의 `OLLAMA_MODEL` 값을 변경하세요.

**Ollama 실행 확인**

```bash
ollama list  # 설치된 모델 목록 확인
```

Ollama는 설치 후 백그라운드에서 자동 실행됩니다. 기본 주소는 `http://localhost:11434` 입니다.

---

### 4. MySQL 데이터베이스 생성

MySQL에 접속해 데이터베이스를 생성합니다.

```sql
CREATE DATABASE dawn_port CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

---

## 설치 및 실행

```bash
# 1. 저장소 클론
git clone https://github.com/your-username/dawn-port.git
cd dawn-port

# 2. 의존성 설치
npm install

# 3. 환경변수 파일 생성
cp .env.example .env
```

`.env` 파일을 열어 아래 [환경변수 설명](#환경변수-설명)을 참고해 값을 입력합니다.

```bash
# 4. 데이터베이스 마이그레이션
npx prisma migrate dev --name init

# 5. 서버 실행
npm run start:dev   # 개발 모드 (변경 시 자동 재시작)
npm run start:prod  # 프로덕션 모드
```

서버가 시작되면 텔레그램으로 시작 메시지와 함께 조작 버튼이 자동 발송됩니다.

---

## 환경변수 설명

`.env.example` 을 복사해 `.env` 로 만들고 아래 값들을 채워 넣습니다.

```env
# MySQL 연결 문자열
# 형식: mysql://유저명:비밀번호@호스트:포트/데이터베이스명
DATABASE_URL="mysql://root:password@localhost:3306/dawn_port"

# NewsAPI 키 (https://newsapi.org 에서 발급)
NEWS_API_KEY=your_newsapi_key_here

# 텔레그램 봇 토큰 (@BotFather 에서 발급)
TELEGRAM_BOT_TOKEN=your_telegram_bot_token

# 텔레그램 채팅 ID (@userinfobot 으로 확인)
TELEGRAM_CHAT_ID=your_chat_id

# Ollama 주소 (기본값: http://localhost:11434)
OLLAMA_HOST=http://localhost:11434

# 사용할 Ollama 모델 (기본값: qwen3:8b)
OLLAMA_MODEL=qwen3:8b

# 서버 포트 (기본값: 3000)
PORT=3000
```

---

## 사용 방법

서버 실행 후 텔레그램에서 등록한 봇으로 이동합니다.

**서버 시작 시** 자동으로 조작 버튼이 발송됩니다.
언제든 `/start` 를 입력하면 메인 메뉴를 다시 불러올 수 있습니다.

### 키워드 추가

1. `➕ 키워드 추가` 버튼을 누릅니다.
2. 채팅창에 키워드를 텍스트로 입력합니다. (예: `반도체`, `AI`, `테슬라`)
3. 추가 확인 메시지와 함께 목록 버튼이 표시됩니다.

### 키워드 관리

`📋 키워드 목록` 버튼을 누르면 등록된 키워드가 표시됩니다.

- 키워드 이름을 누르면 활성(✅) / 비활성(⏸) 상태가 토글됩니다.
- 비활성 키워드는 브리핑에서 제외됩니다.
- `🗑 삭제` 버튼으로 키워드를 제거할 수 있습니다.

### 브리핑 수동 실행

`🚀 브리핑 지금 실행` 버튼을 누르면 즉시 뉴스 수집 및 분석을 시작합니다.
AI 분석에 수분 정도 소요될 수 있습니다.

### 자동 실행

매일 **오전 7시 (KST)** 에 자동으로 브리핑이 발송됩니다.
서버가 실행 중이어야 작동합니다.

---

## REST API

서버 주소 기본값은 `http://localhost:3000` 이며, 모든 경로는 `/api` 로 시작합니다.

| 메서드 | 경로 | 설명 | Body |
|---|---|---|---|
| `GET` | `/api/keywords` | 키워드 전체 목록 조회 | - |
| `POST` | `/api/keywords` | 키워드 추가 | `{ "name": "삼성전자" }` |
| `PATCH` | `/api/keywords/:id/toggle` | 활성/비활성 토글 | - |
| `DELETE` | `/api/keywords/:id` | 키워드 삭제 | - |
| `POST` | `/api/briefing/run` | 브리핑 즉시 실행 | - |

**예시**

```bash
# 키워드 추가
curl -X POST http://localhost:3000/api/keywords \
  -H "Content-Type: application/json" \
  -d '{"name": "반도체"}'

# 키워드 목록 조회
curl http://localhost:3000/api/keywords

# 브리핑 즉시 실행
curl -X POST http://localhost:3000/api/briefing/run
```

---

## 브리핑 흐름

```
매일 오전 7:00 KST 자동 실행 (또는 수동 트리거)
          │
          ▼
활성 키워드 전체를 OR로 합쳐 NewsAPI 단일 요청
(한국어 우선 → 결과 없으면 영어)
          │
          ▼
popularity 순 상위 5개 뉴스 선택 → DB 저장
          │
          ▼
Ollama(qwen3:8b)로 투자 분석 생성
- 시장 동향 요약
- 단기 / 중기 / 장기 투자 전략
- 리스크 요인
          │
          ▼
텔레그램으로 결과 발송
          │
          ▼
DailyReport DB에 이력 저장
```

---

## 주의사항

- 본 프로그램이 제공하는 투자 분석은 AI가 뉴스를 바탕으로 생성한 정보이며, 실제 투자 조언이 아닙니다.
- 투자 결정 및 그에 따른 손익은 전적으로 본인의 책임입니다.
