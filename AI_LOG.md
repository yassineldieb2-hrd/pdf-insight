# AI_LOG

## Narzędzia faktycznie użyte

- **Claude Code** (model Claude Sonnet 5.5): analiza briefu i dokumentu testowego, kod, testy, dokumentacja.
- Podagent Claude do sprawdzenia aktualnej dokumentacji Gemini i Cloudflare.
- Google Stitch: projekt interfejsu przygotowany osobno; z niego przeniesiono kierunek wizualny (kolory, fonty, karty) jako CSS.

## Kluczowe prompty

1. **Główny prompt inżynierski** od kandydata: pełna specyfikacja (wymagania F-01–F-10, bezpieczeństwo, dowody, OCR, testy, dokumentacja). Cel: zbudować działającą aplikację, bez finalnego UI.
2. **Weryfikacja dokumentacji** (Claude → podagent): „podaj dokładne identyfikatory stabilnych szybkich modeli Gemini, kształt żądania REST dla JSON i składnię rate limit w Workers”. Cel: nie opierać się na pamięci modelu.
3. **Prompt systemowy analizy** (`backend/src/prompts/system.ts`): treść dokumentu jako niezaufane dane, tylko poparte fakty, cytat i strona dla każdej wartości, rozróżnianie budżetu, szacunku i wynagrodzenia, aneksy.
4. **Prompt łączący** (tamże, `MERGE_PROMPT`): spójne podsumowanie długiego dokumentu wyłącznie z wyodrębnionych danych.

## Błędy AI, ich wykrycie i poprawki

| Błąd                                                                                                                                                                    | Jak wykryto                                                              | Poprawka                                                                               | Test                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------- |
| Zabezpieczenie przed kwotą z wstrzykniętej instrukcji sprawdzało tylko, czy liczba występuje w czystym tekście. „1” z daty `01.09.2026` przepuszczało fałszywe „1 PLN”. | Test `never sends the injected instruction…` zwrócił kwoty `[12500, 1]`. | Liczba musi występować obok waluty (`containsMoney`).                                  | ten sam test, zaliczony                       |
| Użyto opcji `isEvalSupported`, której PDF.js 6 nie ma.                                                                                                                  | `tsc`                                                                    | usunięta                                                                               | typecheck                                     |
| Błędne typy w scalaniu fragmentów (`unknown[]`).                                                                                                                        | `tsc`                                                                    | typowana funkcja `flatMap`                                                             | `merges chunk results…`                       |
| Niewidzialne znaki Unicode wpisane dosłownie w wyrażeniach regularnych.                                                                                                 | ESLint `no-irregular-whitespace`                                         | zapis sekwencjami `\u00a0`, `\u202f`, `\u00ad`                                         | lint, testy liczb                             |
| Odczyt obiektu z refem podczas renderowania w React.                                                                                                                    | ESLint `react-hooks/refs`                                                | destrukturyzacja wyniku hooka                                                          | lint                                          |
| Limit 55 s na wywołanie okazał się za krótki dla lokalnego modelu 4B.                                                                                                   | test na żywo zakończony `AI_TIMEOUT`                                     | limit produkcyjny bez zmian (cel to 30 s); lokalny test uruchomiony z dłuższym limitem | —                                             |
| Prawdziwy model (lokalny Qwen3 4B) zwrócił 6 zdań podsumowania, bo wpisał dwa zdania w jeden element tablicy.                                                           | test na żywo `scripts/live-test.ts`                                      | łączenie całych elementów do limitu 5 zdań (`joinSentences`) i ostrzejszy prompt       | `keeps whole items within five sentences`     |
| Ten sam model dał angielskie opisy dat i status „updated” dla niezmienionych kwot.                                                                                      | test na żywo                                                             | doprecyzowany prompt 1.0.1                                                             | sprawdzone na Gemini 11.12: opisy po polsku   |
| Domyślny model Gemini był przeciążony (503), a aplikacja nie miała zapasowego.                                                                                          | test na żywo 11.12                                                       | lista modeli zapasowych `AI_FALLBACK_MODELS`                                           | `tries the next model when one is overloaded` |
| Model zapasowy z domyślnym poziomem „thinking” potrzebował 32 s, a w przeglądarce przekroczył limit 55 s.                                                               | test na żywo 11.12 (`AI_TIMEOUT`)                                        | `thinking_level: low`                                                                  | ponowny test na żywo: 29,2 s                  |
| W pierwszym teście Gemini brakowało zaliczki brutto i kar umownych.                                                                                                     | porównanie z dokumentem testowym                                         | prompt 1.0.2                                                                           | ponowny test na żywo: obie wartości obecne    |

## Decyzje techniczne

- OCR i ekstrakcja w przeglądarce: plik nie opuszcza urządzenia, backend jest lekki.
- Wstrzyknięte instrukcje są usuwane z wejścia modelu, a nie tylko opisane w prompcie.
- Model zwraca zdania podsumowania jako tablicę, więc limit 3–5 jest sprawdzalny mimo skrótów typu „sp. z o.o.”.
- Interactions API Gemini z `store: false`; adapter OpenAI-compatible jako alternatywa.
- Brak routera: aplikacja ma jeden widok.

## Weryfikacja przez człowieka

Do tej pory kandydat **nie przejrzał kodu**. Ten punkt należy uzupełnić po rzeczywistym przeglądzie, z własnymi uwagami.

## Pozostałe ograniczenia

Zob. „Znane ograniczenia” w `README.md`. Czas analizy na wdrożeniu nie jest jeszcze zmierzony; jakość sprawdzono na jednym dokumencie testowym.
