# Pubblicare il sito dell'Avv. Barbara Fraccaroli su Aruba

Il sito è nella cartella `studio-fraccaroli/`. Questo file di istruzioni e la cartella `anteprima/` NON vanno caricati online.

## 0. Prima di iniziare: cosa serve

- Il dominio **avv.barbarafraccaroli.it** registrato (ad es. su Aruba).
- Un piano **Hosting Linux** di Aruba collegato al dominio (serve PHP per il modulo di contatto: tutti i piani Hosting Linux lo includono).
- Le credenziali **FTP** dell'hosting: si trovano nell'email di attivazione di Aruba o nel Pannello di controllo → *Hosting Linux* → *Gestione FTP*.

> Nota: `avv.barbarafraccaroli.it` è un sottodominio ("avv.") del dominio `barbarafraccaroli.it`. Se il dominio acquistato è `barbarafraccaroli.it`, bisogna creare il sottodominio "avv" dal pannello (Hosting Linux → *Gestione sottodomini*) e caricare i file nella cartella collegata. In alternativa si può usare direttamente `www.barbarafraccaroli.it`: in questo caso avvisare per aggiornare gli indirizzi nei file (vedi punto 6).

## 1. File da caricare

Tutto il contenuto della cartella `studio-fraccaroli/`, **mantenendo le sottocartelle**:

| File | A cosa serve |
|---|---|
| `index.html` | la pagina principale (home) |
| `privacy.html` | l'informativa privacy |
| `404.html` | la pagina "pagina non trovata" (funziona quando il sito è nella cartella principale del dominio) |
| `separazione-divorzio/` (cartella con `index.html`) | la pagina Separazione e divorzio |
| `affidamento-figli/` (cartella con `index.html`) | la pagina Affidamento dei figli |
| `mediazione-familiare/` (cartella con `index.html`) | la pagina Mediazione familiare |
| `amministrazione-di-sostegno/` (cartella con `index.html`) | la pagina Amministrazione di sostegno |
| `style.css`, `main.js` | aspetto grafico, menu, animazioni e finestra "Richiedi un appuntamento" di tutte le pagine |
| `contact.php` | invio via email del modulo di contatto e della richiesta di appuntamento |
| `foto-barbara-fraccaroli.jpg` | la foto |
| `og-image.jpg` | l'immagine che appare quando il sito viene condiviso (WhatsApp, Facebook, LinkedIn) |
| `favicon.svg` | l'icona nella scheda del browser |
| `robots.txt`, `sitemap.xml` | indicazioni per Google |
| `.htaccess` | impostazioni di sicurezza (file "nascosto": vedi nota sotto) |

## 2. Creare la casella mittente per il modulo

I moduli (contatto e richiesta di appuntamento) inviano le email da `noreply@avv.barbarafraccaroli.it` (o il dominio scelto). Perché non finiscano nello spam:

1. Pannello Aruba → **Email** → *Gestione caselle* → crea la casella `noreply@<dominio>` (anche se nessuno la leggerà).
2. Se il dominio usato è diverso da `avv.barbarafraccaroli.it`, aprire `contact.php` con un editor di testo e cambiare la **riga 5** (`$MITTENTE = ...`) con l'indirizzo creato.

## 3. Caricare i file

**Opzione A – File Manager di Aruba (più semplice)**
1. Pannello di controllo → *Hosting Linux* → **File Manager**.
2. Entrare nella cartella principale del sito (o nella cartella del sottodominio "avv", se creato).
3. Eliminare l'eventuale pagina di cortesia di Aruba (`index.html` o `index.php` già presente).
4. Caricare tutti i file del punto 1.

**Opzione B – FileZilla (programma gratuito)**
1. Aprire FileZilla e inserire: Host `ftp.<dominio>`, Utente e Password FTP, Porta `21`.
2. A destra (il server) aprire la cartella del sito; a sinistra la cartella `studio-fraccaroli`.
3. Selezionare tutti i file a sinistra e trascinarli a destra.

> Il file `.htaccess` inizia con un punto ed è "nascosto". In FileZilla: menu *Server* → *Forza la visualizzazione dei file nascosti*. Sul computer, su Mac premere Cmd+Maiusc+. nella cartella; su Windows: Esplora file → Visualizza → Elementi nascosti.

## 4. Attivare HTTPS (lucchetto)

1. Pannello Aruba → **Certificati SSL**: attivare il certificato per il dominio (in molti piani è incluso; se no, va acquistato).
2. Attendere l'attivazione (di solito da pochi minuti a qualche ora) e verificare che `https://avv.barbarafraccaroli.it` si apra con il lucchetto.
3. **Solo dopo**, aprire `.htaccess` e togliere il `#` all'inizio delle ultime 4 righe (da `RewriteEngine On` in giù), poi ricaricarlo. Così chi scrive l'indirizzo senza https viene portato alla versione sicura.

## 5. Controlli dopo la pubblicazione

- [ ] Il sito si apre da computer e da telefono, con il lucchetto.
- [ ] Il menu in alto (**L'avvocato · Aree di attività · Contatti**) porta alle sezioni con uno scorrimento morbido; su telefono il menu si apre con l'icona ☰ e si chiude dopo la scelta.
- [ ] Dal cellulare e dal tablet, in alto accanto al menu c'è il pulsante **"Chiama"** (su schermi molto piccoli solo l'icona del telefono): toccandolo parte la chiamata allo studio. Sul computer non compare in alto: lì, nella prima schermata, c'è il link discreto "Chiami lo studio: 045 9690450" accanto al pulsante "Richiedi un appuntamento".
- [ ] Nelle quattro pagine di approfondimento c'è, sotto l'introduzione, il riquadro **"In questa pagina"**: ogni voce porta alla sezione giusta. A circa metà pagina c'è il riquadro **"Vuole approfondire la sua situazione?"** con il pulsante dell'appuntamento (si apre la finestra con l'argomento già scelto) e il telefono.
- [ ] Nei moduli (Contatti e finestra dell'appuntamento), se un campo manca o è sbagliato (nome, recapito, email, privacy) il messaggio compare **subito sotto il campo**, in rosso, e il cursore si sposta lì. Con la tastiera (tasto Tab) ogni elemento mostra una cornice visibile.
- [ ] Dal cellulare, toccando il numero (sezione Contatti, fondo pagina, pulsante **"Chiama 045 9690450"** in fondo alle pagine di approfondimento) parte la chiamata allo studio.
- [ ] Toccando l'**indirizzo** (sezione Contatti, fondo pagina e riquadro finale delle pagine di approfondimento) si apre Google Maps su Rigaste San Zeno 25: l'indirizzo stesso è il collegamento, senza la scritta "Apri in Google Maps"; toccando l'**email** si apre il programma di posta.
- [ ] **Richiesta di appuntamento**: premere "Richiedi un appuntamento" (in alto nella home e in fondo a ogni pagina di approfondimento; nella sezione Contatti non c'è, per evitare il doppione con il modulo). Si apre una finestra breve: obbligatori solo il nome e **un recapito** (telefono oppure email); argomento e breve nota sono nella voce facoltativa "Aggiungi argomento e una breve nota". Fare due prove:
  1. solo nome e telefono;
  2. nome, email, argomento e nota compilati.

  Entrambe devono arrivare su avv.barbarafraccaroli@gmail.com con oggetto *"Richiesta appuntamento – Nome"* (controllare anche *Spam*). Nella seconda, rispondendo all'email la risposta deve andare all'indirizzo inserito.
- [ ] **Modulo di contatto** (sezione Contatti della home, con i nomi dei campi sopra le caselle; serve sia per chiedere un appuntamento sia per informazioni; come nella finestra dell'appuntamento bastano il nome e **un recapito**, telefono oppure email, e il messaggio è facoltativo): provare anche a inviarlo con solo il telefono (nell'email ricevuta, la riga Email mostra un trattino) e con solo l'email; inviare un messaggio di prova e verificare che arrivi con oggetto *"Richiesta dal sito – Nome"*. Rispondendo all'email, la risposta deve andare all'indirizzo inserito nel modulo.
- [ ] La pagina "Informativa privacy" si apre dal fondo pagina e da entrambi i moduli.
- [ ] In ogni pagina di approfondimento, subito dopo l'introduzione, compare il riquadro **"Quando può aiutarla lo studio"**; nella home la foto dell'avvocata compare già nella prima schermata, accanto al titolo; più sotto, nella presentazione, i tre titoli dell'avvocata con la loro spiegazione.
- [ ] Scrivendo un indirizzo inesistente (es. `/prova-123`) compare la pagina "pagina non trovata" del sito.

## 5-bis. Da confermare con l'avvocata prima di pubblicare

- [ ] **Primo colloquio** (riquadro "Come si arriva al primo colloquio", in tre passaggi, nella sezione Contatti): durata, se è gratuito o a pagamento (e l'eventuale importo), tempi di risposta alle richieste. Una volta confermati vanno aggiunti nel riquadro: in `index.html` c'è una nota nascosta *"DA CONFERMARE CON L'AVVOCATA"* nel punto esatto.
- [ ] **Frasi sul metodo** nella sezione "L'avvocato" della home (es. "una lunga pratica che permette di indicare con realismo strade, tempi e rischi", "meno conflitto, tempi più brevi"): devono essere approvate da lei per ragioni deontologiche.
- [ ] **Testi giuridici** delle 4 pagine di approfondimento e dei riquadri "Quando può aiutarla lo studio".
- [ ] **Tempi di conservazione dei dati** indicati nell'informativa privacy.
- [ ] Consigliati: una **foto** in alta risoluzione (almeno 600×600 pixel; ora la foto è anche nella prima schermata e l'attuale, di 200×200, su schermi nitidi può apparire poco definita, da salvare come `foto-barbara-fraccaroli.jpg`) e un'**email con il dominio dello studio** (es. `studio@barbarafraccaroli.it`, creabile dal pannello Aruba) al posto di Gmail; in quel caso vedere il punto 6-bis.

## 6. Se si usa un indirizzo diverso da avv.barbarafraccaroli.it

L'indirizzo compare in: tutte le pagine `.html` (canonical, anteprima social, dati per Google), `robots.txt`, `sitemap.xml`, `.htaccess` (ultima riga) e `contact.php` (riga 5). Vanno aggiornati tutti.

## 6-bis. Se cambiano telefono o email

- **Email che riceve i moduli**: `contact.php`, riga 4 (`$DESTINATARIO = ...`).
- **Email mostrata sul sito**: tutte le pagine `.html` (sezione Contatti e fondo pagina) e l'informativa privacy (titolare e diritti); se si abbandona Gmail, togliere anche il paragrafo su Gmail al punto 5 dell'informativa.
- **Numero di telefono**: compare in tutte le pagine `.html`, in `main.js` (finestra appuntamento) e nei messaggi di errore di `contact.php`. Conviene chiedere di aggiornarlo con una sostituzione automatica su tutti i file, per non dimenticarne nessuno.

## 7. Facoltativo ma consigliato

- **Google Search Console** (search.google.com/search-console): aggiungere il sito e inviare `sitemap.xml`.
- **Profilo dell'attività su Google** (Google Business Profile): inserire l'indirizzo del sito, così compare nella scheda di Google Maps.
