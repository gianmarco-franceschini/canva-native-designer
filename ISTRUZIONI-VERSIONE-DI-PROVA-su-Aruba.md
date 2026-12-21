# Versione di prova del sito su Aruba (da mostrare all'avvocata)

Serve a far vedere il sito con un vero indirizzo web **prima** della pubblicazione ufficiale. La copia di prova è già preparata nel file `studio-fraccaroli-PROVA.zip` (nella cartella `anteprima/`). Non va confusa con la cartella `studio-fraccaroli/`, che resta quella da usare per la pubblicazione vera.

## Cosa cambia rispetto alla versione definitiva

| Punto | Versione di prova | Perché |
|---|---|---|
| Google | Vietato l'indicizzazione (intestazione `noindex` nel file `.htaccess` e `robots.txt` con `Disallow: /`) | La prova non deve comparire nei risultati di ricerca |
| Cartella | Il sito sta in una cartella con un nome non ovvio: `prova-sito` | Chi non ha il link non la trova per caso |
| Moduli | In `contact.php` il destinatario è un segnaposto | Le richieste di prova non devono arrivare a Gmail dell'avvocata |
| Pagina 404 e mappa del sito | Non incluse | La pagina 404 funziona solo nella cartella principale; la mappa del sito serve solo al sito vero |

## Passaggi

1. **Estrarre lo ZIP** sul computer: si ottiene la cartella `prova-sito`.
2. **Compilare il destinatario dei moduli** (solo se vuoi provarli): aprire `prova-sito/contact.php` con un editor di testo e sostituire `INSERIRE-QUI-LA-PROPRIA-EMAIL@esempio.it` (riga 4) con **la propria** email. Salvare. Se si salta questo passo il sito si vede lo stesso, ma l'invio dei moduli darà errore.
3. **Creare la casella mittente** `noreply@<dominio>` dal pannello Aruba, come al punto 2 delle istruzioni principali (`ISTRUZIONI-ARUBA-sito-fraccaroli.md`). Senza questa casella le email dei moduli possono non partire o finire nello spam.
4. **Caricare la cartella `prova-sito`** nella cartella principale del sito su Aruba (File Manager o FileZilla, come al punto 3 delle istruzioni principali). Va caricata **intera, con le sottocartelle**, e senza dimenticare il file nascosto `.htaccess`.
5. **Aprire il link** `https://<dominio>/prova-sito/` (se il certificato HTTPS non è ancora attivo, `http://` al posto di `https://`).
6. **Fare un controllo veloce**:
   - la prima schermata con la foto;
   - le 4 pagine di approfondimento e l'informativa privacy;
   - il menu da telefono;
   - il pulsante "Richiedi un appuntamento" (si apre la finestra);
   - il modulo Contatti (con il destinatario cambiato al punto 2: controlla che l'email arrivi a te).
7. **Mandare il link all'avvocata**, ricordando che è una versione di prova e che i testi da confermare sono quelli indicati nella sezione 5-bis delle istruzioni principali.

## Dopo l'approvazione

1. **Eliminare la cartella `prova-sito`** da Aruba.
2. Pubblicare la versione definitiva seguendo `ISTRUZIONI-ARUBA-sito-fraccaroli.md`, usando la cartella `studio-fraccaroli/` (non quella di prova): ha il vero destinatario dei moduli, la pagina 404 e la mappa del sito.

## Attenzione

- Il link di prova non è protetto da password: chiunque lo conosca può aprirlo. Va dato solo all'avvocata.
- Il sito contiene i dati dello studio (indirizzo, telefono, email, partita IVA): non pubblicare il link di prova sui social o in luoghi aperti.
- Il controllo fatto qui è su un server locale in una sottocartella: tutte le pagine, i collegamenti, il menu e la finestra dell'appuntamento funzionano. Il vero invio delle email dipende da Aruba e va provato direttamente lì.
