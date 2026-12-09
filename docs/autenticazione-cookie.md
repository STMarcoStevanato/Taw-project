# Autenticazione tramite cookie

Questa guida descrive il flusso di autenticazione condiviso tra il frontend Angular e l'API Express.

## Panoramica

L'autenticazione usa un JWT firmato dal backend e conservato nel cookie `access_token`. Il token non viene letto o salvato dal codice JavaScript del frontend. Le richieste che modificano dati sono inoltre protette con un token CSRF nel cookie `XSRF-TOKEN`, reinviato nell'header `X-XSRF-TOKEN`.

## Cookie

| Nome | Contenuto e scopo | Attributi |
| --- | --- | --- |
| `access_token` | JWT contenente `user_id` e `role`; durata del JWT: 2 ore. | `HttpOnly`, `Secure`, `SameSite=Lax`, scadenza browser di 2 ore |
| `XSRF-TOKEN` | Token CSRF casuale generato al login (24 byte, codificati in esadecimale). | accessibile al browser, `Secure`, `SameSite=Lax`, scadenza browser di 2 ore |

`HttpOnly` impedisce al JavaScript di leggere direttamente il JWT. Non protegge però da ogni effetto di un eventuale XSS: codice malevolo eseguito nella pagina potrebbe comunque tentare di inviare richieste con i cookie del browser.

`Secure` richiede HTTPS. In produzione l'applicazione deve quindi essere servita su HTTPS. Alcuni browser trattano `localhost` come origine sicura per lo sviluppo; non fare affidamento su questa eccezione per altri host HTTP.

## Flusso di autenticazione

### 1. Login

Il frontend invia email e password a `POST /api/auth/login`. L'API verifica la password con bcrypt e genera un JWT firmato con `JWT_SECRET`, valido per 2 ore.

Nella risposta il backend:

- imposta `access_token` e `XSRF-TOKEN` tramite `Set-Cookie`;
- restituisce i dati dell'utente e il valore CSRF nel JSON.

Il frontend usa i dati dell'utente per aggiornare lo stato in memoria. Non salva il JWT in `localStorage` o `sessionStorage`.

### 2. Richieste autenticate

Il browser invia automaticamente `access_token` alle richieste compatibili con gli attributi del cookie. Il middleware `cookie-parser` rende i cookie disponibili in `req.cookies`; `isAuth` verifica il JWT e aggiunge `user_id` e `role` a `req.user`.

`GET /api/auth/me` restituisce il profilo dell'utente autenticato. La guardia Angular lo usa per ripristinare lo stato utente quando viene aperta una pagina protetta o ricaricata l'applicazione.

### 3. Protezione CSRF

Per `POST`, `PUT` e `DELETE`, `isAuth` richiede che:

1. il browser invii il cookie `XSRF-TOKEN`;
2. la richiesta includa l'header `X-XSRF-TOKEN`;
3. i due valori coincidano.

Angular `HttpClient` è configurato con `withXsrfConfiguration`, usando proprio questi nomi. Con la configurazione di sviluppo attuale, le richieste frontend usano URL relativi `/api/...` e il proxy Angular le inoltra a `http://localhost:3000`, consentendo al client XSRF di aggiungere l'header.

Le richieste `GET` non richiedono il controllo CSRF, ma le route protette richiedono comunque un JWT valido.

### 4. Logout

Il frontend invia `POST /api/auth/logout`. È una richiesta protetta: deve contenere cookie e header CSRF validi. Il backend cancella entrambi i cookie; il frontend azzera anche l'utente mantenuto in memoria.

## Endpoint principali

| Metodo | Endpoint | Autenticazione |
| --- | --- | --- |
| `POST` | `/api/auth/login` | No |
| `GET` | `/api/auth/me` | Cookie `access_token` |
| `POST` | `/api/auth/logout` | Cookie `access_token` e token CSRF |

Gli endpoint applicativi usano gli stessi middleware `isAuth` e, quando necessario, `hasRole` per autorizzare i ruoli `students`, `referents` e `staff`.

## Errori comuni

- **401 Unauthorized**: cookie JWT assente, non valido o scaduto.
- **403 Forbidden**: cookie CSRF o header `X-XSRF-TOKEN` assente, oppure valori non coincidenti.
- Se il browser non conserva o invia i cookie, controllare che frontend e backend usino gli host attesi e che il trasporto soddisfi l'attributo `Secure`. Il backend abilita CORS con credenziali per gli origin locali configurati in `src/app.ts`.

## Riferimenti nel codice

- Backend: [`user.controller.ts`](../backend/src/controllers/user.controller.ts), [`user.service.ts`](../backend/src/services/user.service.ts), [`authHandler.ts`](../backend/src/middleware/authHandler.ts), [`app.ts`](../backend/src/app.ts)
- Frontend: [`auth.service.ts`](../frontend/src/app/features/auth/auth.service.ts), [`auth-guard.ts`](../frontend/src/app/core/guards/auth-guard.ts), [`app.config.ts`](../frontend/src/app/app.config.ts), [`proxy.conf.json`](../frontend/proxy.conf.json)
