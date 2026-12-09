# Catalogo dei componenti frontend

Questo documento descrive componente per componente le responsabilità, le interazioni e i dati scambiati. I percorsi sono relativi alla cartella `frontend`.

## Composizione dell'applicazione

```text
App
└── RouterOutlet
    ├── Home ── Navbar
    ├── Login
    ├── Register
    └── Dashboard ── Sidebar + RouterOutlet
        ├── ApplicationPage
        │   ├── ApplicationList (studenti)
        │   │   ├── ApplicationCreate
        │   │   └── ApplicationDetails
        │   ├── ReferentApplicationList (referenti)
        │   └── StaffApplicationList (staff)
        ├── Gradebook
        ├── ApplicationManage
        │   ├── ApplicationEditMapping
        │   └── ApplicationReview
        └── NotificationList
```

Le pagine sono collegate in [app.routes.ts](src/app/app.routes.ts). Il layout del dashboard contiene una sidebar persistente mentre il `RouterOutlet` interno mostra la pagina attiva.

## Componenti applicativi

### `App`

- **File:** [app.ts](src/app/app.ts)
- **Ruolo:** componente radice; ospita il `RouterOutlet`.
- **Comportamento:** all'avvio chiama `AuthService.restoreSession()` per recuperare l'utente dalla sessione cookie. In caso di sessione non valida, l'utente resta anonimo; la navigazione protetta è gestita dalla guardia.
- **Dati in ingresso/uscita:** nessun input o output.

### `Home`

- **File:** [home.ts](src/app/features/home/home.ts)
- **Ruolo:** pagina pubblica di presentazione dei programmi Erasmus+ e Overseas.
- **Comportamento:** include la `Navbar`, mostra l'azione di accesso quando non c'è un utente autenticato e permette di scorrere alla sezione dei programmi.
- **Dipendenze:** legge l'utente corrente da `AuthService`; usa le immagini in `public/images`.

### `Login`

- **File:** [login.ts](src/app/features/auth/login/login.ts)
- **Ruolo:** pagina di accesso.
- **Comportamento:** valida email e password con un form reattivo, invia i dati tramite `AuthService.login()`, aggiorna l'utente nel servizio e naviga alla home dopo il successo. Mostra errori di credenziali o di richiesta.
- **Dati in ingresso/uscita:** nessun input o output. Link alla pagina `Register`.

### `Register`

- **File:** [register.ts](src/app/features/auth/register/register.ts)
- **Ruolo:** pagina di creazione account.
- **Comportamento:** raccoglie nome, cognome, email, password e ruolo; controlla i campi obbligatori, il formato email e la corrispondenza delle password. Al successo invia l'utente al login; non avvia automaticamente una sessione.
- **Ruoli mostrati nel form:** studente, docente e amministratore; il backend associa le opzioni numeriche ai ruoli applicativi.

### `Dashboard`

- **File:** [dashboard.ts](src/app/features/dashboard/dashboard.ts)
- **Ruolo:** contenitore delle pagine autenticate.
- **Comportamento:** visualizza `Sidebar` e il `RouterOutlet` interno. Non carica direttamente le Application: lo fa la pagina figlia selezionata dal router.

### `ApplicationPage`

- **File:** [application-page.ts](src/app/features/applications/application-page/application-page.ts)
- **Ruolo:** selettore della pagina Application in base al ruolo corrente.
- **Comportamento:** mostra `ApplicationList` agli studenti, `ReferentApplicationList` ai referenti e `StaffApplicationList` allo staff.
- **Dipendenze:** legge il ruolo da `AuthService`.

### `ApplicationList`

- **File:** [application-list.ts](src/app/features/applications/application-list/application-list.ts)
- **Ruolo:** elenco delle Application dello studente.
- **Comportamento:** carica le Application dell'utente, mostra destinazione, referente, anno, periodo e stato. Permette di aprire i dettagli, passare alla gestione e aprire il dialog per creare una nuova Application.
- **Componenti figli:**
  - `ApplicationCreate`, controllato con il model a due vie `visible`;
  - `ApplicationDetails`, alimentato con l'Application selezionata e il model `visible`.
- **Dati in ingresso/uscita:** nessun input o output.

### `ApplicationCreate`

- **File:** [application-create.ts](src/app/features/applications/application-create/application-create.ts)
- **Ruolo:** dialog di creazione di una candidatura.
- **Comportamento:** carica referenti, università, corsi Ca' Foscari e corsi dell'università selezionata. Il form raccoglie anno accademico, periodo e uno o più mapping tra corso estero e corso Ca' Foscari; consente di aggiungere o rimuovere righe di mapping e invia il payload tramite `ApplicationService`.
- **Input/output Angular:** `visible` è un `model(false)` usato dal parent per aprire o chiudere il dialog. Non espone un output separato di creazione completata.
- **Validazione:** campi obbligatori e anno nel formato `YYYY/YY`.

### `ApplicationDetails`

- **File:** [application-details.ts](src/app/shared/components/application-details/application-details.ts)
- **Ruolo:** dialog di sola consultazione dei dettagli di un'Application.
- **Comportamento:** quando il dialog diventa visibile carica i dettagli dei mapping di tutte le versioni, mostra corsi Ca' Foscari/esteri e permette di scaricare il Learning Agreement di una versione. Gli errori di caricamento dei mapping sono isolati per mapping.
- **Input:** `application: Application | null`.
- **Model a due vie:** `visible: boolean`.
- **Servizio:** `ApplicationService`.

### `ReferentApplicationList`

- **File:** [referent-application-list.ts](src/app/features/applications/referent-application-list/referent-application-list.ts)
- **Ruolo:** coda di lavoro del referente.
- **Comportamento:** carica le Application assegnate al referente, calcola i conteggi delle pratiche pendenti e filtra per tutte, pendenti, Learning Agreement, modifiche al piano o esami. La ricerca considera identificativo, dati dello studente, destinazione e anno. Il comando di gestione apre `ApplicationManage`.
- **Dipendenze:** `AuthService`, `ApplicationService`, `Router` e `application-lifecycle.ts` per normalizzare e presentare gli stati.

### `StaffApplicationList`

- **File:** [staff-application-list.ts](src/app/features/applications/staff-application-list/staff-application-list.ts)
- **Ruolo:** coda di verifica finale dello staff.
- **Comportamento:** carica l'elenco staff, mostra le Application in attesa di verifica del Learning Agreement o di approvazione del Transcript e offre ricerca e filtri per tipo di documento. La gestione apre `ApplicationManage`.
- **Dipendenze:** `AuthService`, `ApplicationService`, `Router` e `application-lifecycle.ts`.

### `ApplicationManage`

- **File:** [application-manage.ts](src/app/features/applications/application-manage/application-manage.ts)
- **Ruolo:** pagina centrale di consultazione e gestione di una singola Application.
- **Caricamento:** legge `applicationId` dalla rotta, recupera l'elenco adatto al ruolo e seleziona la versione attiva o quella pendente, secondo lo stato.
- **Schede del template:** riepilogo, piano di studi, documenti e storico versioni.
- **Riepilogo:** mostra destinazione, contatti, date effettive, stato, ruolo responsabile e prossima azione. Nella fase pre-partenza lo studente inserisce date di arrivo e partenza.
- **Piano di studi:** carica i corsi di ogni mapping, visualizza crediti e consente le modifiche previste dallo stato.
- **Documenti:** scarica Learning Agreement e Transcript generato, carica i PDF e consente a referente/staff di scaricare il Transcript caricato quando la revisione è attiva.
- **Revisione:** monta `ApplicationReview` per il referente nei flussi Learning Agreement e Transcript. Per il Transcript l'interfaccia consente l'approvazione, non il rifiuto. Nello stato di competenza, lo staff può completare l'approvazione finale.
- **Stato locale:** usa signal/computed per versione selezionata, permessi, caricamenti, errori, esito e disponibilità delle azioni. Le condizioni visive non sostituiscono i controlli backend.
- **Componenti figli:** `ApplicationEditMapping` per modificare piano/dati e `ApplicationReview` per la decisione del referente.
- **Dati in ingresso/uscita:** nessun input o output; la risorsa è identificata dalla route.

### `ApplicationEditMapping`

- **File:** [application-edit-mapping.ts](src/app/features/applications/application-edit-mapping/application-edit-mapping.ts)
- **Ruolo:** dialog per modificare dati dell'Application e associazioni tra corsi.
- **Input:** `application`, `version` e `mappingCourses`.
- **Model a due vie:** `visible`.
- **Output:** `updated`, emesso dopo il salvataggio riuscito.
- **Comportamento:** in caso di rifiuto del referente permette la modifica dei dati principali e del piano; durante la mobilità consente la modifica dei mapping, mantenendo bloccati quelli con voto o data d'esame registrati. Carica università e corsi per popolare i selettori e calcola i crediti selezionati.
- **Servizio:** invia le modifiche con `ApplicationService.updateApplication()`.

### `ApplicationReview`

- **File:** [application-review.ts](src/app/features/applications/application-review/application-review.ts)
- **Ruolo:** controlli e dialog di conferma della decisione del referente.
- **Input:** `application` e `version`.
- **Output:** `reviewed: boolean`, emesso dopo una decisione completata (`true` per approvazione, `false` per rifiuto).
- **Comportamento:** presenta testo e titolo coerenti con il tipo di revisione. Per il Learning Agreement consente approvazione o rifiuto con motivazione obbligatoria; per il Transcript presenta solo l'approvazione.
- **Servizio:** invia la decisione tramite `ApplicationService.referentApproval()`.

### `Gradebook`

- **File:** [gradebook.ts](src/app/features/applications/gradebook/gradebook.ts)
- **Ruolo:** pagina Libretto, accessibile agli studenti.
- **Comportamento:** carica le Application, prende la versione attiva e i relativi corsi, raggruppando il libretto per Application. Durante la mobilità consente di registrare voto estero e data per mapping non ancora completati.
- **Validazione lato UI:** voto intero tra 18 e 30; data non precedente all'arrivo. Dopo la registrazione aggiorna localmente il mapping e mostra l'esito.
- **Servizi:** `AuthService` e `ApplicationService`.
- **Dati in ingresso/uscita:** nessun input o output.

### `NotificationList`

- **File:** [notification-list.ts](src/app/features/notifications/notification-list/notification-list.ts)
- **Ruolo:** pagina di consultazione delle notifiche.
- **Comportamento:** mostra tutte, lette o non lette; calcola i conteggi; consente di segnare una o tutte le notifiche come lette. Aprendo una notifica apre la gestione della relativa Application.
- **Servizio:** `NotificationService`; il servizio mantiene i dati condivisi con il badge della sidebar.
- **Dati in ingresso/uscita:** nessun input o output.

## Componenti condivisi

### `Navbar`

- **File:** [navbar.ts](src/app/shared/components/navbar/navbar.ts)
- **Ruolo:** barra di navigazione della home.
- **Comportamento:** mostra accesso/registrazione per l'utente anonimo oppure collegamento al dashboard e logout per l'utente autenticato. Durante il logout mostra loading e, in caso di errore, un messaggio.
- **Servizi:** `AuthService` e `Router`.

### `Sidebar`

- **File:** [sidebar.ts](src/app/shared/components/sidebar/sidebar.ts)
- **Ruolo:** navigazione laterale del dashboard.
- **Comportamento:** rende visibili i collegamenti coerenti con il ruolo (Application, Libretto per lo studente, notifiche per gli utenti autenticati), mostra il conteggio non letto e offre i comandi Home e logout.
- **Servizi:** `AuthService`, `NotificationService`, `Router`. Carica le notifiche all'inizializzazione e le svuota localmente dopo il logout.

## Componenti e servizi di supporto

Questi elementi non sono pagine autonome, ma forniscono comportamento condiviso:

| File | Responsabilità |
| --- | --- |
| [auth-guard.ts](src/app/core/guards/auth-guard.ts) | Chiama `GET /auth/me`; consente la navigazione con un ruolo riconosciuto, altrimenti torna alla home o al login. |
| [auth.service.ts](src/app/features/auth/auth.service.ts) | Login, registrazione, logout, recupero sessione e signal dell'utente corrente. |
| [application.service.ts](src/app/features/applications/application.service.ts) | Richieste Application, università/corsi, esami, Learning Agreement e Transcript. |
| [notification.service.ts](src/app/features/notifications/notification.service.ts) | Caricamento e aggiornamento delle notifiche e dei conteggi. |
| [application-lifecycle.ts](src/app/features/applications/application-lifecycle.ts) | Normalizzazione degli stati e descrizione, prossima azione, ruolo responsabile e severità UI. |
| [application.model.ts](src/app/features/applications/application.model.ts) | Tipi delle Application, versioni, mapping, corsi e richieste di modifica/registrazione esame. |

## Percorsi correlati

- Per le URL, la protezione del ramo dashboard e il proxy: [README frontend](README.md).
- Per il funzionamento dei cookie JWT e del token CSRF: [autenticazione tramite cookie](../docs/autenticazione-cookie.md).
