# Ruang Antara (GDGOC ITB 2026)

Cross-Campus Study Buddy & Event News application.

## Project Structure

```text
.
├── client/                 # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── App.tsx
│   │   ├── api.ts
│   │   ├── index.css
│   │   ├── main.tsx
│   │   ├── types.ts
│   │   └── vite-env.d.ts
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── server/                 # Express + TypeScript backend
│   ├── data/
│   │   └── local-db.json
│   ├── src/
│   │   ├── data/
│   │   │   └── campuses.ts
│   │   ├── services/
│   │   │   ├── db.ts
│   │   │   └── scraper.ts
│   │   ├── index.ts
│   │   ├── test.ts
│   │   └── types.ts
│   ├── .env.example
│   ├── package.json
│   ├── schema.sql
│   └── tsconfig.json
├── .gitignore
├── package.json
└── README.md
```

## Getting Started

### 1. Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm run dev
```

### 2. Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
### 3. Gitpush 
```bash 
git add.
git commit -m "deskripsi"
git push
```