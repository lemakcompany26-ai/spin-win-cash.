
# 🎡 SPIN & WIN CASH

A mobile-friendly interactive rewards platform featuring a landing page, prize wheel, knowledge quizzes, community chat and user account dashboard.

## Project Overview

SPIN & WIN CASH is designed to provide users with an interactive gaming experience with transparent rules, recorded results and account management.

### Main Features

- Responsive landing page.
- Background video support.
- User registration and sign-in interface.
- Interactive prize wheel.
- Knowledge quiz interface.
- Community chat interface.
- User account dashboard.
- Bank details management.
- Withdrawal request interface.
- Withdrawal history.
- Terms and privacy page.
- Backend API integration.

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- Fetch API
- Browser-based responsive interface

### Planned Backend
- Node.js
- Express.js
- PostgreSQL
- Secure authentication
- Server-side game and quiz processing
- Payment and withdrawal management
- Real-time community messaging

### Hosting and Deployment
- GitHub for source code management.
- Vercel for frontend hosting.
- A suitable Node.js hosting provider for the backend.
- PostgreSQL hosting for persistent application data.

## Project Structure

```text
spin-win-cash/
│
├── index.html
├── spin.html
├── account.html
├── terms.html
├── README.md
│
└── assets/
    ├── css/
    │   └── styles.css
    │
    ├── js/
    │   ├── api.js
    │   ├── common.js
    │   ├── landing.js
    │   ├── spin.js
    │   └── account.js
    │
    ├── images/
    │   └── hero-poster.jpg
    │
    └── videos/
        └── hero.mp4
```

## Installation

### 1. Download or Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Open the project folder in your preferred code editor.

### 2. Add Project Files

Make sure all HTML, CSS and JavaScript files are saved in their correct directories.

### 3. Add Media Assets

Optional background video:

```text
assets/videos/hero.mp4
```

Optional video poster image:

```text
assets/images/hero-poster.jpg
```

### 4. Run Locally

You can use the Live Server extension in Visual Studio Code or another local development server.

Do not rely on opening individual HTML files directly for testing API requests.

## Backend API Requirements

The frontend expects a backend API with the following endpoints.

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Authenticate a user |
| POST | `/api/auth/logout` | Sign out |

### Account Management

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/account` | Retrieve account information |
| PUT | `/api/account/profile` | Update profile |
| PUT | `/api/account/bank` | Save bank details |

### Game and Quiz

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/game/spin` | Request a server-controlled spin |
| GET | `/api/quiz/current` | Retrieve current question |
| POST | `/api/quiz/answer` | Submit an answer |

### Community

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/community/messages` | Retrieve messages |
| POST | `/api/community/messages` | Send a message |
| POST | `/api/community/media` | Upload approved media |

### Withdrawals

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/withdrawals` | Submit withdrawal request |

## Backend Response Examples

### Account Response

```json
{
  "fullName": "Example User",
  "email": "user@example.com",
  "phone": "+2348000000000",
  "walletBalance": 0,
  "totalConfirmedRewards": 0,
  "pendingWithdrawals": 0,
  "bank": {
    "bankName": "Example Bank",
    "accountName": "Example User",
    "accountNumberMasked": "******1234"
  },
  "withdrawals": []
}
```

### Spin Response

```json
{
  "segmentIndex": 0,
  "prizeAmount": 1000,
  "prizeLabel": "₦1,000",
  "message": "Result recorded"
}
```

The server must determine the actual prize and record the result. The browser must never determine or modify a user's reward.

### Quiz Response

```json
{
  "question": {
    "id": "question-001",
    "number": 1,
    "total": 40,
    "text": "What is the capital of Nigeria?",
    "options": [
      {
        "id": "a",
        "text": "Lagos"
      },
      {
        "id": "b",
        "text": "Abuja"
      },
      {
        "id": "c",
        "text": "Ibadan"
      },
      {
        "id": "d",
        "text": "Kano"
      }
    ]
  }
}
```

The server must check answers and calculate the final score.

## Game Rules and Reward Integrity

The production application must:

- Publish reward eligibility and game rules.
- Disclose relevant prize odds and limitations.
- Use server-authoritative prize selection.
- Store every confirmed result in the database.
- Prevent users from changing scores or prizes through browser tools.
- Never display false winnings.
- Never require an unlock fee to release an advertised or earned reward.
- Maintain a record of all payout requests and decisions.

If any game uses paid participation or chance-based rewards, obtain appropriate legal review before launching it in each target location.

## Security Requirements

Before production deployment:

1. Use HTTPS.
2. Use secure, HttpOnly session cookies.
3. Hash passwords using a suitable password-hashing algorithm.
4. Validate and sanitize all user inputs on the backend.
5. Implement rate limiting.
6. Protect sensitive API routes.
7. Use role-based administrator permissions.
8. Keep secret keys out of frontend JavaScript.
9. Encrypt sensitive personal and financial data appropriately.
10. Validate uploaded media files and enforce size limits.
11. Moderate public messages and uploaded content.
12. Maintain transaction and administrative audit logs.

## Environment Variables

Configure backend environment variables through your hosting provider.

Example:

```env
NODE_ENV=production
PORT=3000
DATABASE_URL=
SESSION_SECRET=
APP_URL=
PAYMENT_SECRET_KEY=
PAYMENT_PUBLIC_KEY=
```

These are examples of backend configuration names. Never commit actual credentials or secret values to GitHub.

## Vercel Deployment

1. Push the project to GitHub.
2. Sign in to Vercel.
3. Select Add New Project.
4. Import the SPIN & WIN CASH repository.
5. Configure the project.
6. Deploy.
7. Test the deployed website.

The frontend currently uses:

```javascript
const API_BASE = "";
```

If your backend is hosted separately, update this to your backend's public URL and configure CORS and secure cookie settings correctly.

## Development Status

| Component | Status |
|---|---|
| Landing page | Frontend created |
| Game page | Frontend created |
| Prize wheel interface | Frontend created |
| Quiz interface | Frontend created |
| Account dashboard | Frontend created |
| Withdrawal interface | Frontend created |
| Terms page | Starter template created |
| Backend API | Required |
| Database | Required |
| Secure authentication | Required |
| Admin dashboard | Not yet implemented |
| Real-time chat | Backend integration required |
| Payment integration | Not yet implemented |
| Production security review | Required |

## Important Notice

The current repository contains the frontend implementation and API integration points. It is not yet a complete production rewards platform.

Real user accounts, game results, quiz scoring, chat persistence and withdrawals require a functioning backend and database.

Do not advertise the platform as paying users until payment processing, reward funding, verification and withdrawal operations have been tested successfully.

## License

All rights reserved.

SPIN & WIN CASH.
