# PDF Insight

Aplikacja webowa, która wczytuje plik PDF, tworzy krótkie podsumowanie i zamienia treść w uporządkowane dane JSON. Tekst i OCR są przetwarzane w przeglądarce; do modelu AI trafia wyłącznie wyodrębniony tekst, po wyraźnej zgodzie użytkownika.

**Demo:** https://yassineldieb2-hrd.github.io/pdf-insight/
**Wygląd:** kolory, typografia i układ kart według projektu z Google Stitch (przeniesione jako CSS, bez kopiowania kodu ekranów).

![Wynik analizy przykładowego dokumentu w działającym demo](docs/img/demo.png)

## Architektura

```mermaid
flowchart LR
  subgraph Przeglądarka["Przeglądarka (GitHub Pages)"]
    U[Plik PDF] --> V[Walidacja] --> E[PDF.js: tekst wg stron]
    E -->|strony bez tekstu| O[Tesseract.js: OCR pol+eng]
    E --> C[Zgoda użytkownika]
    O --> C
  end
  C -->|tekst stron| W
  subgraph W["Cloudflare Worker"]
    S[Origin, limity, rozmiar] --> I[Usuwanie wstrzykniętych instrukcji]
    I --> K[Podział na fragmenty] --> L[LLM] --> Z[Zod + 1 ponowna próba]
    Z --> D[Weryfikacja cytatów, deduplikacja]
  end
  D --> R[Walidacja w przeglądarce, widok, eksport JSON]
```

| Katalog        | Zawartość                                                                     |
| -------------- | ----------------------------------------------------------------------------- |
| `shared/`      | Schematy Zod, wykrywanie instrukcji, weryfikacja dowodów, chunking, selektory |
| `backend/src/` | Worker, pipeline analizy, adaptery dostawców AI, prompt systemowy             |
| `src/`         | Hooki, ekstrakcja PDF, OCR, komponenty interfejsu                             |
| `tests/`       | Vitest (jednostkowe i backend), Playwright (przeglądarka)                     |

## Stack

React 19, Vite, TypeScript (strict), PDF.js, Tesseract.js, Zod, Cloudflare Workers, Gemini API (Interactions), Vitest, Playwright, ESLint, Prettier.

## Uruchomienie lokalne

Wymagany Node 24 (serwer deweloperski uruchamia TypeScript bez kompilacji).

```bash
npm ci
cp .env.example .env        # zostaw tylko VITE_API_URL
cp .env.example .dev.vars   # ustaw AI_API_KEY i pozostałe zmienne backendu
npm run dev:api             # API: http://localhost:8787/analyze
npm run dev                 # aplikacja: http://localhost:5173/pdf-insight/
```

## Zmienne środowiskowe

| Zmienna           | Gdzie                | Opis                                      |
| ----------------- | -------------------- | ----------------------------------------- |
| `VITE_API_URL`    | frontend (publiczna) | Adres backendu bez `/analyze`             |
| `VITE_BASE`       | build                | Ścieżka GitHub Pages, np. `/pdf-insight/` |
| `AI_PROVIDER`     | backend              | `gemini` lub `openai-compatible`          |
| `AI_MODEL`        | backend              | np. `gemini-3.5-flash-lite`               |
| `AI_API_KEY`      | backend, **sekret**  | Klucz dostawcy                            |
| `AI_BASE_URL`     | backend              | Tylko dla `openai-compatible`             |
| `ALLOWED_ORIGINS` | backend              | Dozwolone originy, po przecinku           |

Klient nie może wybrać modelu ani adresu dostawcy.

## Wdrożenie

1. **Backend:** w `wrangler.jsonc` ustaw `ALLOWED_ORIGINS` na `https://<użytkownik>.github.io`, potem:
   ```bash
   npx wrangler login
   npx wrangler secret put AI_API_KEY
   npm run deploy:api
   ```
2. **Frontend:** utwórz repozytorium na GitHub; w _Settings → Secrets and variables → Actions → Variables_ dodaj `VITE_API_URL` (adres Workera); w _Settings → Pages_ wybierz źródło **GitHub Actions**; wypchnij gałąź `main`.
3. **Weryfikacja:** przeanalizuj prawdziwy PDF na publicznym adresie i pobierz JSON.

Do działania demo przez 14 dni potrzebne są darmowe limity Cloudflare Workers i Gemini. Aktualne limity darmowego planu Gemini widać w Google AI Studio; nie są gwarantowane.

## Bezpieczeństwo

- Klucz API istnieje tylko w sekretach backendu. `.env` i `.dev.vars` są ignorowane przez Git.
- CORS i kontrola nagłówka `Origin`. Nagłówek można sfałszować poza przeglądarką, dlatego dodatkowo działają limity: 5 żądań/min na klienta i 20/min łącznie (binding Cloudflare, liczony per lokalizacja, przybliżony) oraz maks. 5 równoległych analiz na instancję.
- Limity: plik 10 MB, 150 stron, 400 000 znaków, żądanie 1,5 MB (liczone podczas odczytu). Dłuższe dokumenty są odrzucane, nigdy przycinane.
- Błędy to wyłącznie kody; bez stack trace, bez treści odpowiedzi dostawcy. Treść dokumentów nie jest logowana.
- Brak `dangerouslySetInnerHTML`; CSP w zbudowanej stronie; PDF.js, OCR i dane językowe serwowane z własnej domeny.
- Darmowy plan Gemini nie daje wydatków (brak rozliczeń); po włączeniu rozliczeń ustaw limit budżetu.

## Ochrona przed prompt injection

1. Prompt systemowy jest oddzielony od treści; dokument jest opisany jako niezaufane dane i opakowany w znaczniki, których nie może sam zamknąć.
2. Heurystyki (PL/EN) wykrywają zdania skierowane do AI i **usuwają je przed wysłaniem do modelu**. Trafiają do `insights.securityFindings` z numerem strony.
3. Model nie ma narzędzi i musi zwrócić JSON zgodny ze schematem.
4. Kwota widoczna w usuniętym fragmencie musi wystąpić jako kwota w czystym tekście, inaczej jest odrzucana.

To obrona warstwowa, **nie gwarancja**. Instrukcja sformułowana nietypowo, w innym języku lub ukryta w obrazie może nie zostać wykryta przez heurystyki.

## OCR

Uruchamiany tylko dla stron z mniej niż 100 znakami tekstu, ładowany leniwie, język polski i angielski, maks. 20 stron. Strony nieodczytane oznaczają analizę jako niepełną. Strona mieszana (dużo tekstu i obraz ze skanem) nie jest kierowana do OCR.

## Weryfikacja dowodów

Każda kwota, data, zmiana i punkt kluczowy ma cytat i numer strony. Cytat jest „potwierdzony” tylko wtedy, gdy po normalizacji (spacje, Unicode, cudzysłowy) dosłownie występuje w tekście, a dla kwot także zawiera wartość. Potwierdzenie oznacza obecność cytatu, nie poprawność interpretacji. Nie podajemy procentów „pewności”.

## Testy

```bash
npm run lint && npm run typecheck && npm test
npx playwright install chromium && npm run test:e2e
node --use-system-ca scripts/live-test.ts plik.pdf   # prawdziwy model
```

### Wyniki (10.12.2026, lokalnie, Windows 11)

| Zestaw                                                                      | Wynik                                                                                                   | Model AI           |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------ |
| Lint, Prettier, typecheck, build                                            | bez błędów                                                                                              | —                  |
| Vitest: 66 testów                                                           | zaliczone                                                                                               | atrapa             |
| Playwright: 14 testów (desktop i 360 px), w tym prawdziwy OCR               | zaliczone                                                                                               | atrapa             |
| Test na żywo: lokalny Qwen3 4B (Ollama), `public/przyklad.pdf`              | JSON poprawny za 1. razem, cytaty kwot i dat potwierdzone, 118 s; błędy jakości w AI_LOG                | prawdziwy, lokalny |
| Test na żywo (11.12): Gemini, dokument testowy 12 stron, przeglądarka z OCR | zmiana ze skanu (13 100 PLN od 2027-04-01, 135 użytkowników), kwoty i odrzucenie 1 PLN poprawne; 29,2 s | prawdziwy          |

Testy z dokumentem rekrutacyjnym wymagają lokalnej kopii w `tests/fixtures/private/test.pdf` (nie jest w repozytorium); w CI są pomijane.

## Wydajność

Zmierzone 11.12.2026 na dokumencie testowym (12 stron, 1 strona OCR): z prawdziwym Gemini **29,2 s** łącznie, w tym 26,8 s AI (dwa pierwsze modele zwróciły 503 z powodu przeciążenia, odpowiedział trzeci). Z atrapą modelu ekstrakcja, OCR i walidacja trwają ok. 4 s. To pojedynczy pomiar; przy przeciążeniu darmowego planu czas może przekroczyć 30 s.

## Prywatność

Pliki PDF nie opuszczają przeglądarki. Tekst stron jest wysyłany do backendu i dostawcy AI po zaznaczeniu zgody. Żądania do Gemini mają `store: false`. W darmowym planie Gemini Google może używać treści do ulepszania usług, więc nie należy przesyłać dokumentów poufnych. Historia jest opcjonalna, lokalna (maks. 10 wyników), zawiera wynik z krótkimi cytatami, bez plików i pełnego tekstu.

## Zgodność z wymaganiami

| ID   | Wymaganie                                 | Status                                           |
| ---- | ----------------------------------------- | ------------------------------------------------ |
| F-01 | Wgrywanie PDF, maks. 10 MB                | zaimplementowane i przetestowane                 |
| F-02 | Odczyt tekstu                             | zaimplementowane i przetestowane                 |
| F-03 | Podsumowanie 3–5 zdań                     | zaimplementowane i sprawdzone na Gemini          |
| F-04 | JSON wg schematu, Zod, 1 ponowienie       | zaimplementowane i przetestowane (atrapa)        |
| F-05 | Widok, podgląd, pobranie JSON             | zaimplementowane i przetestowane                 |
| F-06 | Stany: pusty, ładowanie, błąd, ponowienie | zaimplementowane i przetestowane                 |
| F-07 | Publiczne demo                            | wdrożone (GitHub Pages + Cloudflare Workers)     |
| F-08 | Długie dokumenty                          | zaimplementowane i przetestowane (atrapa)        |
| F-09 | Historia analiz                           | zaimplementowane i przetestowane                 |
| F-10 | OCR                                       | zaimplementowane i przetestowane (prawdziwy OCR) |

## Znane ograniczenia

- Strony z tekstem i skanem jednocześnie nie są OCR-owane.
- Rekonstrukcja tabel jest przybliżona; układy wielokolumnowe mogą mieszać kolejność.
- OCR może mylić znaki; cytaty ze stron OCR potwierdzają zgodność z rozpoznanym tekstem, nie z obrazem.
- Wykrywanie zmian i klasyfikacja kwot zależą od modelu i nie są opinią prawną.
- Darmowy plan Workers ma limit czasu CPU; bardzo długie dokumenty mogą go przekroczyć (niesprawdzone na wdrożeniu).
