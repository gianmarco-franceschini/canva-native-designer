# Pubblicare il sito dell'Avv. Barbara Fraccaroli su Aruba

Il sito è nella cartella `studio-fraccaroli/`. Questo file di istruzioni NON va caricato online.

## 0. Prima di iniziare: cosa serve

- Il dominio **avv.barbarafraccaroli.it** registrato (ad es. su Aruba).
- Un piano **Hosting Linux** di Aruba collegato al dominio (serve PHP per il modulo di contatto: tutti i piani Hosting Linux lo includono).
- Le credenziali **FTP** dell'hosting: si trovano nell'email di attivazione di Aruba o nel Pannello di controllo → *Hosting Linux* → *Gestione FTP*.

> Nota: `avv.barbarafraccaroli.it` è un sottodominio ("avv.") del dominio `barbarafraccaroli.it`. Se il dominio acquistato è `barbarafraccaroli.it`, bisogna creare il sottodominio "avv" dal pannello (Hosting Linux → *Gestione sottodomini*) e caricare i file nella cartella collegata. In alternativa si può usare direttamente `www.barbarafraccaroli.it`: in questo caso avvisare per aggiornare gli indirizzi nei file (vedi punto 6).

## 1. File da caricare

Tutto il contenuto della cartella `studio-fraccaroli/`, **mantenendo le sottocartelle**:

| File | A cosa serve |
|---|---|
| `index.html` | la pagina del sito |
| `privacy.html` | l'informativa privacy |
| `404.html` | la pagina "pagina non trovata" (funziona quando il sito è nella cartella principale del dominio) |
| `separazione-divorzio/` (cartella con `index.html`) | la pagina Separazione e divorzio |
| `affidamento-figli/` (cartella con `index.html`) | la pagina Affidamento dei figli |
| `mediazione-familiare/` (cartella con `index.html`) | la pagina Mediazione familiare |
| `amministrazione-di-sostegno/` (cartella con `index.html`) | la pagina Amministrazione di sostegno |
| `style.css`, `main.js` | aspetto grafico, menu e animazioni di tutte le pagine |
| `contact.php` | invio del modulo di contatto |
| `foto-barbara-fraccaroli.jpg` | la foto |
| `og-image.jpg` | l'immagine che appare quando il sito viene condiviso (WhatsApp, Facebook, LinkedIn) |
| `favicon.svg` | l'icona nella scheda del browser |
| `robots.txt`, `sitemap.xml` | indicazioni per Google |
| `.htaccess` | impostazioni di sicurezza (file "nascosto": vedi nota sotto) |

## 2. Creare la casella mittente per il modulo

Il modulo invia le email da `noreply@avv.barbarafraccaroli.it` (o il dominio scelto). Perché non finiscano nello spam:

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
- [ ] Il numero di telefono, toccato dal cellulare, avvia la chiamata.
- [ ] La mappa mostra la posizione corretta (Rigaste San Zeno 25); se il segnaposto è spostato, segnalarlo.
- [ ] **Modulo di contatto**: inviare un messaggio di prova e verificare che arrivi su avv.barbarafraccaroli@gmail.com (controllare anche *Spam*). Rispondendo all'email, la risposta deve andare all'indirizzo inserito nel modulo.
- [ ] La pagina "Informativa privacy" si apre dal footer e dal modulo.

## 6. Se si usa un indirizzo diverso da avv.barbarafraccaroli.it

L'indirizzo compare in: `index.html` (canonical, anteprima social, dati per Google), `robots.txt`, `sitemap.xml`, `.htaccess` (ultima riga) e `contact.php` (riga 5). Vanno aggiornati tutti.

## 7. Facoltativo ma consigliato

- **Google Search Console** (search.google.com/search-console): aggiungere il sito e inviare `sitemap.xml`.
- **Profilo dell'attività su Google** (Google Business Profile): inserire l'indirizzo del sito, così compare nella scheda di Google Maps.
