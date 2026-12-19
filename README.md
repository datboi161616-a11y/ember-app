# Ember

A dark, private symptom log for iPhone. One question per screen, free-tap body pins rated 1–10, reminders at times she picks, and a doctor-ready PDF.

- Today screen: "Log symptoms" or one-tap "I feel fine"
- Log flow (one question per screen): symptoms (or "I feel fine", which skips to review) → bleeding → colour/texture (if bleeding) → body pins → overall pain → context/medicine → review
- History with a 30-day pin map; tap any log to view, edit or delete
- Optional hormone results (urine monitor, saliva or blood test)
- CSV export, JSON backup/restore; data never leaves the phone

## Free install

Every push to `main` builds `Ember-unsigned.ipa` in GitHub Actions (free on a public repo). Download it from the run's artifacts and install with Sideloadly using a free Apple ID. Re-sign every 7 days.

## Develop

```
npm ci
npm test && npm run typecheck
npx expo start
```
