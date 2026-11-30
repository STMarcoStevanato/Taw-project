# Frontend — Erasmus & Overseas

Applicazione web Angular per gestire le candidature di mobilità, i Learning Agreement, il libretto degli esami e il Transcript of Records. L'interfaccia è localizzata in italiano e cambia funzionalità in base al ruolo autenticato: studente, referente o staff.

Per una descrizione dettagliata di ogni pagina e componente, consulta il [catalogo dei componenti](COMPONENTS.md).

## Indice

- [Tecnologie e requisiti](#tecnologie-e-requisiti)
- [Avvio e comandi](#avvio-e-comandi)
- [Struttura del progetto](#struttura-del-progetto)
- [Routing](#routing)
- [Autenticazione e autorizzazione](#autenticazione-e-autorizzazione)
- [Funzionalità per ruolo](#funzionalità-per-ruolo)
- [Servizi e API](#servizi-e-api)
- [Modello e flusso delle Application](#modello-e-flusso-delle-application)
- [Stato, form ed errori](#stato-form-ed-errori)
- [Tema e stile](#tema-e-stile)
- [Build e test](#build-e-test)
- [Estendere il frontend](#estendere-il-frontend)
- [Risoluzione dei problemi](#risoluzione-dei-problemi)

## Tecnologie e requisiti

- Angular 22 e Angular CLI 22
- TypeScript 6
- RxJS per le richieste HTTP e la composizione asincrona
- Angular Signals per lo stato locale dei componenti e i valori derivati
- PrimeNG e PrimeIcons per i componenti dell'interfaccia
- npm 10.8.1 (indicato nel `package.json`)
- Node.js compatibile con le versioni di Angular e dei pacchetti installati
- Backend raggiungibile su `http://localhost:3000` per l'avvio locale standard

## Avvio e comandi

Da una shell nella cartella `frontend`:

```bash
npm install
npm start
```

Il frontend è disponibile normalmente su `http://localhost:4200`. Il server Angular usa [proxy.conf.json](proxy.conf.json): inoltra le richieste browser che iniziano con `/api/` a `http://localhost:3000` e rimuove il prefisso `/api` prima di inviarle al backend.

Comandi disponibili:

| Comando | Descrizione |
| --- | --- |
| `npm start` | Avvia il server di sviluppo Angular con il proxy API. |
| `npm run build` | Crea la build di produzione. |
| `npm run watch` | Ricompila in modalità sviluppo a ogni modifica. |
| `npm test` | Avvia il test runner Angular configurato nel progetto. |
| `npx ng` | Esegue direttamente Angular CLI. |

La build di produzione è la configurazione predefinita. I limiti di bundle e di dimensione degli stili sono definiti in [angular.json](angular.json).

## Struttura del progetto

```text
src/
├── main.ts                         # Bootstrap dell'app Angular
├── styles.css                      # Stili globali, font e token di colore
└── app/
    ├── app.ts                      # Root component e ripristino sessione
    ├── app.config.ts               # Router, HttpClient, CSRF e tema PrimeNG
    ├── app.routes.ts               # Rotte pubbliche e protette
    ├── core/
    │   └── guards/                 # Guardie di navigazione
    ├── features/
    │   ├── auth/                   # Login, registrazione, servizio e tipi
    │   ├── applications/           # Candidature, mapping, libretto e documenti
    │   ├── dashboard/              # Layout autenticato con sidebar
    │   ├── home/                   # Pagina pubblica
    │   └── notifications/          # Notifiche e relativo servizio
    └── shared/
        └── components/             # Navbar, sidebar e dettagli Application
```

Le pagine sono componenti Angular standalone. I componenti e i relativi template e fogli di stile sono organizzati per feature; i tipi condivisi delle Application si trovano in `features/applications/application.model.ts`.

## Routing

| Percorso | Pagina | Accesso |
| --- | --- | --- |
| `/` | Home pubblica | Pubblico |
| `/login` | Login | Pubblico |
| `/register` | Registrazione | Pubblico |
| `/dashboard` | Reindirizza a `/dashboard/applications` | Richiede autenticazione |
| `/dashboard/applications` | Elenco Application specifico per ruolo | Richiede autenticazione |
| `/dashboard/applications/:applicationId/manage` | Dettaglio e gestione di una Application | Richiede autenticazione |
| `/dashboard/gradebook` | Libretto degli esami | Richiede autenticazione; funzione destinata agli studenti |
| `/dashboard/notifications` | Elenco notifiche | Richiede autenticazione |

Il `authGuard` è applicato al ramo `/dashboard`. La visibilità dei menu e delle funzioni è adattata al ruolo; l'autorizzazione effettiva deve essere sempre verificata anche dal backend.

## Autenticazione e autorizzazione

All'avvio, il root component prova a ripristinare l'utente chiamando `GET /api/auth/me`. La guardia richiama lo stesso endpoint quando protegge una navigazione. Le credenziali di sessione non sono mantenute in `localStorage`: il JWT è nel cookie `access_token` `HttpOnly`.

Per le richieste che modificano dati, Angular `HttpClient` è configurato per copiare il cookie `XSRF-TOKEN` nell'header `X-XSRF-TOKEN`. Il proxy fa apparire le chiamate API come richieste relative `/api/...`, compatibili con il client XSRF Angular.

Il flusso completo, gli attributi dei cookie e i controlli CSRF sono descritti in [autenticazione tramite cookie](../docs/autenticazione-cookie.md).

La schermata di login memorizza in un signal l'oggetto utente restituito dall'API; il logout invia una richiesta al backend e poi azzera l'utente e lo stato delle notifiche nel frontend.

## Funzionalità per ruolo

### Studente

- Consulta le proprie Application e ne visualizza i dettagli.
- Crea una candidatura selezionando referente, università ospitante, anno accademico, periodo e coppie di corsi Ca' Foscari/estero.
- Carica il Learning Agreement e segue gli aggiornamenti di stato.
- Se il referente rifiuta la candidatura, può modificare i dati e il piano di studi.
- Durante la mobilità può modificare i mapping; un mapping con esame già registrato viene bloccato alla modifica.
- Inserisce nel **Libretto** voto estero e data d'esame. Il voto deve essere un intero tra **18 e 30** e la data non può precedere l'arrivo registrato.
- Quando gli esami sono tutti registrati, genera e scarica il Transcript of Records; successivamente carica il PDF per la revisione.

### Referente

- Consulta le Application assegnate, con ricerca e filtri per candidature, modifiche al Learning Agreement ed esami da approvare.
- Esamina le versioni pendenti del Learning Agreement o delle modifiche proposte.
- Nella revisione del Transcript può scaricare il file caricato e approvarlo. Il frontend non espone un'azione di rifiuto del Transcript.

### Staff / Overseas Office

- Consulta le Application che richiedono la verifica finale del Learning Agreement o del Transcript.
- Scarica il Transcript caricato per la verifica e completa l'approvazione finale disponibile nello stato corrente.

## Servizi e API

I servizi Angular centralizzano le chiamate HTTP. Le richieste usano il prefisso frontend `/api`; il proxy di sviluppo lo rimuove prima di contattare Express.

### Autenticazione — `AuthService`

| Operazione | Endpoint frontend |
| --- | --- |
| Login | `POST /api/auth/login` |
| Registrazione | `POST /api/users` |
| Profilo/sessione corrente | `GET /api/auth/me` |
| Logout | `POST /api/auth/logout` |

### Application — `ApplicationService`

| Operazione | Endpoint frontend |
| --- | --- |
| Application dello studente | `GET /api/applications/student/:studentId` |
| Crea Application | `POST /api/applications` |
| Application del referente | `GET /api/applications/referent/:referentId` |
| Elenco Application per staff | `GET /api/applications` |
| Aggiorna Application e mapping | `PUT /api/applications/:applicationId` |
| Aggiorna date mobilità | `PATCH /api/applications/:applicationId/mobility-dates` |
| Approva/rifiuta una versione come referente | `POST /api/applications/:applicationId/version/:versionId/referent-approval` |
| Approva una versione come staff | `POST /api/applications/:applicationId/version/:versionId/staff-approval` |
| Referenti e università | `GET /api/referents`, `GET /api/universities` |
| Corsi di un'università | `GET /api/universities/:universityId/courses` |
| Corsi e voti di un mapping | `GET /api/exams/mapping/:mappingId` |
| Registra un esame | `POST /api/exams` |
| Genera/scarica Learning Agreement | `GET /api/versions/:versionId/learning-agreement` |
| Carica Learning Agreement | `POST /api/versions/:versionId/learning-agreement` |
| Stato upload Learning Agreement | `GET /api/versions/:versionId/learning-agreement/status` |
| Genera/scarica Transcript | `GET /api/versions/:versionId/records-file` |
| Carica Transcript | `POST /api/versions/:versionId/records-file` |
| Scarica Transcript già caricato | `GET /api/versions/:versionId/records-file/uploaded` |

I download PDF sono richieste `HttpClient` con `responseType: 'blob'`; i caricamenti usano `FormData` con i campi `LEARNING_AGREEMENT` o `TRANSCRIPT_OF_RECORDS`.

### Notifiche — `NotificationService`

| Operazione | Endpoint frontend |
| --- | --- |
| Carica notifiche | `GET /api/notifications` |
| Segna una notifica come letta | `PATCH /api/notifications/:notificationId/read` |
| Segna tutte come lette | `PATCH /api/notifications/read-all` |

Il servizio conserva le notifiche in un signal e fornisce valori derivati per conteggio totale, non lette e lette. Aprendo una notifica non letta, viene prima marcata come letta e poi si apre la relativa Application.

## Modello e flusso delle Application

`Application` descrive i dati anagrafici e di stato, la destinazione, le date effettive e le versioni del piano di studi. Le versioni contengono mapping; i dettagli dei corsi e degli esami vengono caricati tramite il servizio.

Il flusso utente rappresentato nel frontend è:

1. **Created** — lo studente carica il Learning Agreement.
2. **Awaiting Learning Agreement approval by referent** — il referente valuta la versione.
3. **Awaiting Learning Agreement approval by staff** — lo staff completa la verifica pre-partenza.
4. **Pre departure completed** — lo studente inserisce date di arrivo e partenza.
5. **Mobility in progress** — lo studente registra gli esami nel Libretto. Può proporre modifiche ai corsi; i mapping con voti registrati sono bloccati.
6. **Awaiting learning agreement** — dopo una modifica dei corsi, lo studente carica il Learning Agreement aggiornato; l'Application passa quindi a **Awaiting changes approval**, dove il referente valuta la nuova versione.
7. **Getting exam score** — dopo la generazione del Transcript, lo studente ne carica il PDF.
8. **Waiting exam score approval by referent** — il referente scarica e approva il Transcript.
9. **Waiting exam score approval by staff** — lo staff effettua l'approvazione finale.
10. **Closed** — la procedura è completata.

Se il referente rifiuta il Learning Agreement iniziale, lo studente può correggere i dati e il piano di studi e inviare una nuova versione. Lo stato `Awaiting LA changes approval` è supportato per compatibilità con Application già esistenti.

Le descrizioni, il prossimo passo, il ruolo responsabile e la severità visuale sono centralizzati in `application-lifecycle.ts`. `normalizeApplicationState()` normalizza il nome dello stato prima dei confronti. Gli stati del backend restano la fonte autorevole per le transizioni.

## Stato, form ed errori

- I componenti usano `signal()` per stato locale e `computed()` per permessi, filtri, conteggi e condizioni dei pulsanti.
- Le richieste HTTP restituiscono `Observable`; i componenti aggiornano loading, dati e messaggi tramite `subscribe()` e gli operatori RxJS.
- I form di login/registrazione e creazione Application usano Reactive Forms; altre interazioni usano `ngModel`.
- Gli errori e gli stati di caricamento sono mostrati nelle pagine con componenti PrimeNG, invece di assumere che la richiesta sia riuscita.
- Le verifiche frontend migliorano l'esperienza, ma non sostituiscono validazione, autenticazione e autorizzazione backend.
- `application.model.ts`, `auth.model.ts` e `notification.model.ts` contengono le interfacce delle richieste e risposte usate dalle pagine.

## Tema e stile

- [styles.css](src/styles.css) definisce font, sfondo, testo, bordi e palette condivisa.
- [app.config.ts](src/app/app.config.ts) configura il preset Aura di PrimeNG con il blu come colore primario, disattiva il dark mode e abilita il ripple.
- Gli stili specifici vivono accanto ai componenti (`*.css`); gli elementi comuni riutilizzano i token globali `--app-*` e i token PrimeNG `--p-*`.
- I colori di stato restano distinti dove hanno significato funzionale, ad esempio per errori, avvisi e successi.
- Le immagini statiche sono servite dalla cartella `public/`.

## Build e test

```bash
npm run build
npm test
```

Il progetto configura il test runner tramite il builder unit-test di Angular (`@angular/build:unit-test`). Non sono definiti script separati per lint o type-check nel `package.json`.

## Estendere il frontend

Per aggiungere una funzionalità:

1. collocare pagina, template e stile nella feature corrispondente sotto `src/app/features/`;
2. aggiungere o aggiornare i tipi del payload/risposta nel relativo file `*.model.ts`;
3. centralizzare le chiamate HTTP nel service della feature, usando il prefisso `/api`;
4. registrare la rotta in `app.routes.ts` e applicare la guardia se la pagina richiede autenticazione;
5. aggiungere le voci di navigazione al sidebar solo per i ruoli pertinenti;
6. mantenere nel backend i controlli definitivi su ruolo, dati e transizioni di stato.

## Risoluzione dei problemi

- **Le API restituiscono 404**: verificare che il backend sia attivo su `localhost:3000` e che la richiesta parta da un URL `/api/...` gestito dal proxy.
- **Redirect al login o 401**: controllare che il backend sia in esecuzione, che i cookie siano presenti e che la sessione non sia scaduta.
- **Errore CSRF/403 su una modifica**: verificare il cookie `XSRF-TOKEN`, l'header `X-XSRF-TOKEN` e la configurazione Angular in `app.config.ts`.
- **Cookie non inviati in locale**: i cookie di autenticazione sono `Secure`; usare gli host di sviluppo documentati e verificare il supporto `localhost` del browser. Per i dettagli, consultare la [guida ai cookie](../docs/autenticazione-cookie.md).
- **Build non aggiornata**: controllare che le modifiche siano nei file sorgente sotto `src/` e riavviare il server Angular se la configurazione del proxy è stata modificata.
