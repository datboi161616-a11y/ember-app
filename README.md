# Ember

A private symptom diary for iPhone, made for tracking endometriosis. It asks one question per
screen, so logging stays manageable on a bad day, and it can turn the history into a PDF for a
doctor's visit.

## What it does

- **Quick logging:** one question at a time, or a single tap on "I feel fine"
- **Body map:** tap where it hurts and rate each spot from 1 to 10
- **History:** a 30-day pain map, with every entry open to view, edit or delete
- **Doctor report:** a PDF summary, plus CSV export
- **Reminders** at the times you choose
- **Optional hormone results** from a urine monitor, saliva test or blood test

## Privacy

Entries are stored on the phone. There is no account and no server. Data only leaves the phone
when you export or share it yourself.

## How it's built

- **Expo / React Native** with **TypeScript**
- The data model (`src/model.ts`) is kept separate from the screens so it can be tested on its own
- GitHub Actions runs the tests and type check, then builds the iPhone app on every push to `main`

## Develop

```
npm ci
npm test && npm run typecheck
npx expo start
```

## Install without a paid Apple account

Every push to `main` builds `Ember-unsigned.ipa` in GitHub Actions. Download it from the run's
artifacts and install it with Sideloadly and a free Apple ID. It has to be re-signed every 7 days.

---

Ember is a personal tracking tool. It doesn't give medical advice.

Built with the help of AI coding tools.
