# BookChat - Book Discussion Website

A solo-developed book discussion web application (Global Version).

## Tech Stack

- **Frontend:** React, TypeScript, Vite
- **Backend:** Firebase (Firestore, Realtime Database, Cloud Functions, Authentication)
- **Search:** Algolia InstantSearch
- **External API:** Google Books API
- **Deployment:** Firebase Hosting

## Key Features

- Book search and registration (Google Books API integration)
- Discussion questions per book (up to 3 per user)
- Real-time chat
- Book subscription and rating
- Social login (Google)
- Real-time notification system
- Daily open chat rooms

## Project Structure

```
bookchat-eng/
├── src/                   # React source files
│   ├── components/        # React components
│   ├── pages/             # Page components
│   ├── hooks/             # Custom hooks
│   ├── services/          # Firebase & API services
│   ├── types/             # TypeScript type definitions
│   └── utils/             # Utility functions
├── public/                # Static assets
├── functions/             # Firebase Cloud Functions
├── firestore.rules        # Firestore security rules
├── database.rules.json    # Realtime Database rules
└── firebase.json          # Firebase configuration
```

## Links

- Website : [bookchat-eng](https://bookchat-eng.web.app/)
- Notion(Korean) : [Notion](https://omniscient-cross-bcd.notion.site/bookchat-31ab4b4655828041bc0fe9cb80e7d1a2)
