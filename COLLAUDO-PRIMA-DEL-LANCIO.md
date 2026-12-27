# Collaudo prima di mettere online il sito dell'Avv. Fraccaroli

Quattro verifiche. Per ciascuna: cosa è già stato provato qui (browser simulato, server di prova) e cosa resta da fare sul sito vero.

## 1. Grafica su smartphone e computer
**Già provato (simulato):** 11 formati (telefoni, tablet, computer) × 6 pagine: nessuno scorrimento orizzontale, pulsanti toccabili, menu e finestra appuntamento funzionanti, schermate controllate a vista.
**Da fare tu, su apparecchi veri:**
- [ ] Aprire il sito di prova su almeno un iPhone e un Android e su un tablet.
- [ ] Controllare: testo leggibile senza ingrandire, menu che si apre e si chiude, tendina «Aree di attività», pulsante «Richiedi un appuntamento», modulo con la tastiera aperta.
- [ ] Rotare lo schermo (verticale/orizzontale) e provare un telefono con schermo piccolo.

## 2. Modulo funzionante
**Già provato:** compilazione, errori accanto ai campi, invio, messaggio di conferma, protezione dallo spam; l'email arriva a una casella di prova.
**Da fare su Aruba (non verificabile prima):**
- [ ] Sostituire il segnaposto alla riga 4 di `contact.php` con l'email dello studio.
- [ ] Inviare 3 richieste di prova, anche da un telefono: devono arrivare entro pochi minuti, controllando anche la posta indesiderata.
- [ ] Verificare che il messaggio di conferma compaia e che con solo nome (senza telefono né email) il modulo chieda un recapito.
- [ ] Se le email finiscono nello spam: configurare SPF e DKIM sul dominio dal pannello Aruba.

## 3. Approvazione dell'avvocata
Vedi `DOMANDE-PER-L-AVVOCATA.md` e `BOZZA-FAQ-sito-fraccaroli.md`.
- [ ] Testi giuridici (pagine delle aree, domande frequenti).
- [ ] Qualifiche e dati professionali (iscrizione all'Ordine, P.IVA, polizza RC, formazione).
- [ ] Informativa privacy e avvertenze nei moduli.
- [ ] Primo colloquio: durata, eventuale costo e quando viene comunicato.
- [ ] Conservare per iscritto la sua approvazione.

## 4. Configurazione finale
- [ ] Dominio e hosting intestati all'avvocata.
- [ ] Caricare il contenuto della cartella `studio-fraccaroli` nella cartella principale del dominio (con `.htaccess`).
- [ ] Attivare HTTPS dal pannello Aruba, poi togliere il «#» dalle quattro righe di reindirizzamento nel `.htaccess`.
- [ ] Controllare che `www` e senza `www` portino a un solo indirizzo, e che ogni pagina si apra con il suo URL: `/`, `/separazione-divorzio/`, `/affidamento-figli/`, `/mediazione-familiare/`, `/amministrazione-di-sostegno/`, `/privacy.html`.
- [ ] Una pagina inesistente deve mostrare la 404 del sito.
- [ ] Titoli e descrizioni: già scritti per pagina (lunghezze nei limiti). Dopo la pubblicazione verificare in Google Search Console con «Controllo URL».
- [ ] Inviare `sitemap.xml` in Search Console; controllare `robots.txt`.
- [ ] Misurare la velocità reale con PageSpeed Insights.
- [ ] Aggiornare la scheda Google Business Profile con il link al sito.
