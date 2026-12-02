# Beryndia

시즌 5를 준비하는 미니베르디아 플레이어를 위한 한국어 웹사이트입니다. 홈에서 직업과 스킬을 검색하고, 공략 게시판과 경기 룰북을 열 수 있습니다. 장비 도감에서 신화 유물 9종, 고대 유물 11종, 균열 무기 4종의 모델, 유형, 역할, 스킬을 확인할 수 있습니다.

## 서버에서 열기

Node.js 22 이상에서 별도 의존성 설치 없이 실행합니다.

```sh
npm start
```

기본 포트는 3000입니다. 같은 컴퓨터의 브라우저에서 `http://localhost:3000`을 엽니다. `PORT`와 `HOST`로 포트와 바인딩 주소를 지정할 수 있습니다.

서버로 접속하는 사용자가 올린 공략은 기본적으로 `.beryndia-data/`에 저장되어 서버를 재시작해도 유지됩니다. 호스팅할 때는 공개 디렉터리 밖의 영구 볼륨을 `BERYNDIA_DATA_DIR`로 지정할 수 있습니다. 공략은 닉네임으로 등록합니다.

## 설치 없이 브라우저에서 열기

```sh
npm run export -- Beryndia.html
```

생성된 HTML은 브라우저에서 바로 열 수 있습니다. 이미지와 게임 데이터가 파일에 들어 있습니다. 이 버전에서 작성한 공략은 해당 브라우저에만 저장됩니다.

## 자료 출처

`public/game-data.json`, `public/weapons.json`, `public/relics.json`, `public/rifts.json`은 제공된 미니베르디아 룰지와 MagicSpells, Skript에서 확인한 내용을 요약합니다. 직업 유형은 플레이 참고용 분류입니다. 스킬 이미지와 룰지 삽화의 출처는 `public/assets/sources.json`에 있습니다. 첫 화면의 마을 파노라마와 슬롯 및 아이템 그림은 제공된 베르디아 리소스팩에서 가져왔습니다. 사이트 로고는 처음 사용하던 B 로고입니다. 직업 무기는 제공된 Armourer’s Workshop 모델에서 렌더링했습니다. 각 원본 경로는 `public/assets/pack-sources.json`에 있습니다.

## GitHub Pages에서 공략 자동 공개

1. Supabase 프로젝트의 SQL Editor에서 `tools/supabase-guides.sql`을 실행합니다.
2. **Project URL**과 **Publishable key**(`sb_publishable_`로 시작)를 아래 이름으로 설정하고 HTML을 내보냅니다. Supabase secret 키를 사용하지 마세요.

```sh
BERYNDIA_SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
BERYNDIA_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY \
npm run export -- Beryndia.html
```

3. 생성한 HTML을 GitHub Pages의 `index.html`로 배포합니다. 공개 사이트에서 등록한 글은 Supabase에 저장되며, 새 브라우저에서도 조회할 수 있습니다.

## Cloudflare에서 사이트와 공략 API 공개하기

Node.js 22 이상을 설치한 컴퓨터에서 파일의 압축을 풉니다. Windows에서는 `Deploy-Beryndia.cmd`를 더블클릭하고 브라우저에서 Cloudflare 로그인을 승인합니다. 터미널에서 직접 배포하려면 같은 폴더에서 실행합니다.

```sh
npm ci
npm run cloudflare:login
npm run cloudflare:deploy
```

로그인 명령이 연 브라우저에서 Cloudflare 계정의 접근을 승인합니다. 배포 명령이 D1 데이터베이스를 만들거나 기존 데이터베이스를 선택하고, 테이블과 공개 공략 7편을 마이그레이션한 뒤 Worker와 사이트를 배포합니다. 마지막에 표시되는 `workers.dev` 주소가 공개 사이트입니다. 다음 배포에는 같은 명령을 다시 실행하면 됩니다. 기존 GitHub Pages는 별도로 계속 사용할 수 있습니다.

## Cloudflare 대시보드에서 GitHub 연결하기

Cloudflare의 **Workers & Pages → Create application → Import a repository**에서 `Kldro/Beryndia`를 선택합니다. Worker 이름은 `beryndia`, 배포 브랜치는 `cloudflare`, 루트 디렉터리는 저장소 루트, **Deploy command**는 `npm run cloudflare:deploy`로 지정합니다.

빌드 토큰에는 계정의 **D1: Edit** 권한이 필요합니다. Cloudflare가 만든 기본 빌드 토큰에 이 권한을 추가하거나 같은 권한을 가진 토큰을 Workers의 빌드 설정에서 선택합니다. 토큰은 Cloudflare 대시보드에서 관리합니다.

첫 배포는 D1을 만들고 기존 공략 7편을 복원합니다. 이후 `cloudflare` 브랜치에 푸시하면 같은 데이터베이스를 사용해 새 버전을 배포합니다.

## 패치노트 업데이트

새 게임 업데이트는 `public/patch-notes.json`의 `entries` 맨 앞에 추가합니다. 직업과 장비의 확정 변경값은 대응되는 도감 데이터에도 반영합니다.

공유용 1200×630 PNG를 `public/assets/patch-<버전 ID>-preview.png`에 넣고, 해당 버전의 `previewImage`에 `/assets/`로 시작하는 경로를 지정합니다. `previewImageAlt`에는 카드의 핵심 변경을 텍스트로 적습니다.
