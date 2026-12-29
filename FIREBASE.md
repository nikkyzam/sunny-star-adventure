# Cloud backup with Firebase

The game can keep a copy of each family's progress in the cloud, so it isn't lost with a device.
It is **off** on the site until the two values below are set, and after that it is still off for
every family until a grown-up turns it on (behind the sum, on "Grown-ups: how are the kids doing?").

The code is in `src/game/cloud.ts`. It talks to Firebase with plain web requests: no library.

## What is stored

One document per family, at `families/<family code>` in Cloud Firestore:

- `data`: the game's saved values for that device (each kid's made-up nickname as numbers, look,
  pet and progress).
- `updated`, `v`: when it was saved, and the format version.

Never stored: real names, e-mail, anything a child types, verses a grown-up typed, a child's
painting. The device signs in with Firebase's "anonymous" sign-in (no name, no password).

The family code is 16 random letters and digits made on the device. Whoever has it can read and
replace that family's copy, so the page tells grown-ups to keep it private.

## Set it up (about ten minutes, once)

1. Go to https://console.firebase.google.com and add a project (Analytics is not needed).
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable.**
3. **Build → Firestore Database → Create database** (production mode; pick a region near your players).
4. In Firestore, open **Rules**, paste the rules below and publish.
5. **Project settings → General → Your apps → Web app (</>)**: register an app. From the config it
   shows, copy `apiKey` and `projectId`.
6. In the GitHub repository: **Settings → Secrets and variables → Actions → Variables**, add
   - `VITE_FIREBASE_API_KEY` = the apiKey
   - `VITE_FIREBASE_PROJECT_ID` = the projectId
7. Push any change (or run the "Deploy to GitHub Pages" workflow by hand). The grown-ups' page now
   has a "☁️ Cloud backup" part.
8. In the Google Cloud console, restrict the API key to your site's address
   (APIs & Services → Credentials → the Browser key → Website restrictions →
   `https://nikkyzam.github.io/*`), so other sites can't use it.

A Firebase web apiKey is not a secret (it is in every web page that uses Firebase); the rules and
the key's website restriction are what protect the data.

## Firestore rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/{code} {
      // one family's copy: readable and writable only by its exact code, never listed
      allow get, delete: if request.auth != null;
      allow create, update: if request.auth != null
        && code.matches('^[A-HJ-NP-Z2-9]{16}$')
        && request.resource.data.keys().hasOnly(['v', 'updated', 'data'])
        && request.resource.data.data is string
        && request.resource.data.data.size() < 950000;
      allow list: if false;
    }
  }
}
```

## Cost

Firebase's free plan (Spark) allows 20,000 writes and 50,000 reads a day. A device backs up at
most once every three minutes of play, and only when something changed, so one child playing an
hour makes about 20 writes. The free plan covers roughly a thousand children playing an hour a day.

## Before you turn it on for real families

- The privacy page (`public/privacy.html`) already describes the cloud backup. Read it and check
  it matches how you run the project.
- Children's data in the cloud brings legal duties (COPPA in the US, GDPR in Europe): a grown-up
  must choose it (they do: it is behind the sum and off by default), and you must be able to
  delete a family's copy on request (the page has "Delete the cloud copy"; you can also delete
  `families/<code>` in the Firebase console).
- Old copies are not removed by themselves. To clear copies nobody has touched for a year, add a
  Firestore TTL policy or delete by the `updated` field now and then.

## Testing

`scripts/shots-kids.mjs` builds the game pointed at a stand-in for Firebase that runs inside the
test, and checks turning it on, what is and isn't sent, backing up, restoring on a second device
and deleting. Nothing leaves the computer.
