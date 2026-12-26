# Rappakalja web app: specification

Status: first version implemented. This document records the decisions for the rewrite. Ideas deferred for later are listed at the end.

## Purpose

A web app that makes playing Rappakalja more convenient for friends and family: no pens, no paper slips, and no manual score keeping. Players use the physical cards by default, or an optional built-in word list. The board is optional: the app must work fully without it.

## Guiding principles

- **Keep attention on the table.** Players should look at their phones as little as possible. Explainers only write and submit their explanation. Everything else, such as guessing and voting, happens out loud at the table.
- **The hämy coordinates.** Any work the app needs, such as recording guesses and awarding points, falls to the hämy. Each step is kept to as few taps as possible.
- **No board rules.** Nothing in the app depends on board positions, spinner squares or categories.
- **UI language is Finnish.**

## Roles

- **Hämy:** reads the card, writes the correct explanation, reads all explanations aloud, records guesses and awards points. The role rotates every round.
- **Explainer (selittäjä):** every other player. Writes one explanation per round and guesses out loud.

## Round flow

1. **Start.** The hämy starts the round. The app automatically rolls a **number: 1–5, or "?"**, each at a 1-in-6 chance. The number picks which word on the card is used, and "?" means the hämy chooses freely. The hämy can re-roll. **Only the hämy sees the number.**
2. **Writing.** The hämy can optionally type in the word and share it right away, before writing the correct explanation. Explainers then see the word on their writing screen; without it their screen just asks them to listen. Re-rolling the number clears a shared word. Explainers submit their explanation and can edit it until the hämy closes submissions. The hämy saves the correct explanation the same way, plus their own fake one if that room setting is on, and can edit them until closing. Submissions can only be closed once the correct explanation is saved. The hämy sees how many players have submitted (for example "4/5"), but not the contents yet.
3. **Checking.** The hämy sees all explanations with their authors and marks:
   - any **correct or almost-correct** explanations. The rules tell the hämy to be generous.
   - any **identical fake explanations**.

   The special cases below may cancel the round at this point.
4. **Reading.** The app shows the hämy the explanations in a fair random order, including the correct one, without author names. An explanation marked correct is left out of this list. The hämy reads them aloud.
5. **Guessing.** Players guess out loud at the table. The hämy records each player's pick with one tap per player.
6. **Scoring.** The app calculates suggested points. The hämy can adjust them, then confirms. Points are broadcast, with an animation for each player who scored.
7. **Next round.** The hämy role passes to the next player.

Explainers' screens never show other players' explanations. The server sends explanation contents only to the hämy.

### With the built-in word list

If the room setting is on, the game is played without the physical cards:

- Instead of a number, the app draws a word and its explanation from [server/words.json](../server/words.json). Old and modern words are drawn equally often, and a used or skipped word doesn't appear again in the same room (unless the whole list runs out).
- Only the hämy receives the drawn word. The word can't be edited. Its explanation prefills the correct explanation input, which stays editable. Nothing is shared or saved until the hämy does it with the usual buttons.
- The hämy can skip the word and get a new one. That clears the shared word and the saved explanations.
- The words come from Wikisanakirja (CC BY-SA 4.0). The attribution is in the drawer's "Tietoja" (about) section.
- Words should be obscure but not all old. Medical diagnoses, violence, war, racism and discrimination are left out.

### Without scoring

If the room has scoring turned off, the app is only a replacement for pen and paper:

- Steps 3, 5 and 6 are skipped. The hämy doesn't mark explanations, record guesses or award points.
- In step 4, the hämy sees all explanations in random order **with author names**. The group handles correct answers, duplicates and points itself.
- There's no score drawer and no point animation.

## Scoring rules

These follow the official rules (Uusi Rappakalja, Tactic). No house rules apply.

### Before reading

| Situation | Outcome |
|---|---|
| Exactly **one** player wrote a correct or almost-correct explanation | That player gets **2 points**. Their explanation isn't read, and they sit out the guessing. |
| **Two or more** players wrote a correct explanation | **Round cancelled.** Each of them gets **2 points**. The same hämy continues with a new card. |
| **Two or more** players wrote the same fake explanation | **Round cancelled.** Any player who wrote a correct explanation still gets 2 points. The same hämy continues with a new card. |

When a round is cancelled, its points are awarded immediately. Explanations are cleared, the number is re-rolled, and writing starts again.

### After guessing

Every player guesses except the hämy and anyone sitting out.

- Guessing the correct explanation: **1 point** per guesser.
- Each fake explanation earns its author **1 point** for every player who picked it.
- A player may pick their own explanation as a bluff. That pick earns **no points** for anyone.
- **The hämy gets 2 points** if nobody guessed the correct explanation *and* nobody wrote it.
- If the "hämy's own explanation" setting is on, the hämy gets **1 point** for every player who picks the hämy's fake.
- If the "funniest explanation" setting is on, the hämy can award **+1** to the winner of an out-loud vote. The hämy can pick more than one winner on a tie, or skip the vote that round.

### Worked examples

The hämy is H, and the players are A, B, C and D.

| # | What happened | Points |
|---|---|---|
| 1 | Nobody wrote the correct answer. A and B guess correctly, C picks A's explanation, D picks C's. | A 2, B 1, C 1, D 0, H 0 |
| 2 | A wrote an almost-correct answer and sits out. B picks C's explanation, C picks D's, D picks C's. | A 2, C 2, D 1, B 0, H 0 |
| 3 | Nobody wrote or guessed the correct answer. A picks B's, B picks A's, C and D pick B's. | B 3, A 1, H 2, C 0, D 0 |
| 4 | Nobody guessed correctly. A picks their own explanation, B, C and D pick A's. | A 3, H 2, B 0, C 0, D 0 |
| 5 | A and C both wrote the correct answer. | Round cancelled. A 2, C 2. Same hämy, new card. |

## Scoring screens (hämy)

These replace steps 3–6 of the round flow when scoring is on.

### 1. Checking, before reading aloud

- The hämy sees every explanation with its author.
- Tapping **"Oikein"** marks an explanation correct. With one marked, the screen shows that the player gets 2 points and sits out the guessing. With two or more marked, it offers to cancel the round.
- A **"Samanlaiset selitykset"** button cancels the round because of duplicate fakes.
- **"Jatka"** moves on to the reading list: the explanations in random order and **numbered**, so players can guess by number ("I pick number 3").

### 2. Recording guesses

- The explanations appear in the same numbered order they were read. Next to them are name chips for the players who still have to guess. The hämy taps a player's name under the explanation that player picked.
- Each player can be assigned to only one explanation. Tapping their name under another explanation moves them there.
- The correct explanation is marked (✓) on the hämy's screen.
- A counter shows progress (for example "4/4 arvattu"). "Jatka" becomes available once everyone has a pick. Players who are away can be skipped.

```
 1. Vanha unkarilainen tilavuusmitta    [Liisa]
 2. Alentava nimitys matruuseille       [Mikko] [Anna]
 3. Murresana, joka tarkoittaa rähisijää
 4. Riikinkukko pyrstö pystyssä  ✓      [Pekka]

 Arvaamatta: –                     4/4 arvattu
                                    [ Jatka ]
```

### 3. Points summary

- Every player is listed with their suggested points and a short reason (for example "2 picked your explanation").
- Each row has −/+ buttons for adjustments.
- If the funniest explanation vote is on, an optional "Hauskin selitys" pick comes here.
- **"Vahvista pisteet"** confirms the points and broadcasts them.

## Score

- The score is **total points earned**. It is not a board position.
- Live totals are in the drawer (see "Drawer").
- When the hämy confirms points:
  - **Players who scored** see an animation on their own screen: a large "+3" with a short confetti burst and the reason underneath (for example "2 picked your explanation, 1 for guessing correctly"). It lasts about 2–3 seconds and can be dismissed with a tap.
  - **Players who scored 0** see a brief, low-key "Ei pisteitä tällä kierroksella" message.
  - Afterwards, **everyone, including the hämy, sees a round summary** listing each player's points from the round. It stays visible until the next round starts or the player dismisses it.
  - No vibration or sound.
- **No fixed end by default.** A room can optionally set **points to win**.

### Winner announcement

- It triggers when confirmed points take one or more players to or past the points-to-win target. The personal animations play as usual. Then everyone sees a **winner screen** ("Mikko voitti!") with a bigger celebration and the final standings, in place of the normal round summary.
- **Ties:** if more than one player passes the target in the same round, the one with the most points wins. If they're still exactly equal, they share the win.
- **The hämy decides what happens next**, so nobody can move the game on before the group agrees. The hämy's screen offers two choices, and other players see that they're waiting for the hämy:
  - **Jatka peliä:** continue with the same scores. There are no further announcements unless the target is raised in the settings.
  - **Lopeta peli:** end the game (see "Ending a game").

### Ending a game

- A game ends from the winner screen (the hämy's choice) or from **"Lopeta peli"** in the drawer, which any player can use. The drawer option always asks for confirmation first ("Haluatko varmasti lopettaa pelin?").
- When the game ends, everyone sees a **game over screen** with the final standings. Without scoring, it just says the game has ended.
- **"Uusi peli"** is available only on the game over screen, not during a game. Any player can start it. It resets all scores to 0 and keeps the same players, seating order and settings. The player who starts it is the first hämy of the new game. It also asks for confirmation.
- The room stays open after the game ends, until it expires.

## Drawer

Everything that isn't part of the round itself lives in one drawer, opened from a single small icon in a corner of the gameplay view. Sections, in this order:

1. **Pisteet:** live totals sorted from highest to lowest. The current hämy is marked, and departed players are greyed out. Hidden when scoring is off.
2. **Pelaajat:** the seating order, which can be rearranged by dragging, plus a way to remove a player. Disconnected players are marked.
3. **Kutsu:** the room code, join link and QR code.
4. **Asetukset:** room settings, which any player can change.
5. **Säännöt:** the rules summary.
6. **Tietoja:** links to the author's site and the source code, and attribution for the word list.
7. **Lopeta peli:** end the game for everyone, after a confirmation dialog.
8. **Poistu pelistä:** leave the game yourself.

## Room settings

| Setting | Default |
|---|---|
| Words from the app instead of the cards | Off |
| Scoring in the app | On |
| Points to win (scoring only) | None, so the game is open-ended |
| Hämy adds their own fake explanation | Off |
| Funniest explanation vote (+1, scoring only) | Off |

## Room lifecycle

### Creating

- On the front page, a player taps "Luo peli", chooses the room settings and enters their name.
- The room gets a short room code (see "Room codes and join link"). The creator first sees the code, join link and QR code, since that's when everyone needs to join.

### Room codes and join link

- **Code format:** 5 random letters drawn only from consonants (for example `KRPTM`), generated on the server.
  - Letters only, so phone users don't have to switch keyboards.
  - No vowels, so codes can't accidentally spell words. This also removes look-alikes such as O/0 and I/l.
  - Displayed in capitals. Input is case-insensitive.
  - Checked against active rooms and drawn again if already taken. About 20 consonants give roughly 3.2 million codes.
- **Guessing protection:** after many wrong codes in a row, the server briefly blocks further attempts from the same client.
- **Join link:** every room has a link of the form `/r/KRPTM`. Opening it goes to the name field with the code filled in. A device that has already joined the room goes straight back into the game. An expired room's link shows the same "game has ended" message as its code.
- **Sharing:** the drawer's "Kutsu" section shows the code, a "Kopioi linkki" button and a QR code. On devices that support it, a "Jaa" button opens the device's own share menu.

### Joining

- Players join with the room code and their name.
- Names must be unique within a room. A duplicate name is rejected with a request to pick another. Exception: joining with the name of a player who is currently disconnected continues as that player, for example after switching to another phone. The old device loses access.
- Players can join mid-game. They start with 0 points and join the hämy rotation from the next round on.

### Identity and reconnecting

- Each browser gets a random player ID stored on the device. There are no accounts or passwords.
- Refreshing the page, a phone going to sleep or a lost connection all return the player to the room as the same player, with their points and any explanation already submitted.
- A disconnected player stays in the room. The hämy's submission count shows who hasn't submitted, so the hämy can carry on without them.
- A player counts as **away** once they've been disconnected for 60 seconds. The grace period keeps a phone that briefly sleeps from being treated as gone. Away players are skipped in rotation, and an away hämy can be skipped by others.
- If the hämy is away, any player can skip the hämy's turn (see "Hämy rotation") so the game isn't stuck.

### Control

- **Every player is equal.** There's no host. Any player can change room settings or remove a player.
- Settings changes take effect from the next round and are announced to everyone in the room (for example "Mikko turned on the funniest explanation vote").

### Hämy rotation

- Players form a **seating order**. It starts as join order, and any player can drag it into the real seating order from the drawer.
- After each completed round, the hämy role passes to the next player in the order, wrapping around at the end. The next hämy can't be picked by hand.
- Players who join mid-game go to the end of the order. Away and departed players are skipped.
- A cancelled round (see the special cases) keeps the same hämy.
- **Skipping a turn:** the hämy can skip their turn, for example if they're busy with something else. The role passes to the next player and a new round starts. Explanations submitted so far are discarded and no points are awarded. Skipping is possible until the reading step starts. If the hämy is away, any player can skip the turn on their behalf at any point of the round, so the game can't get stuck.

### Leaving

- A player can leave from the drawer. A removed player is treated the same way.
- If the hämy leaves or is removed mid-round, the round is discarded and the role passes to the next player.
- A player who has left keeps their points on the scoreboard, greyed out, and gets them back if they rejoin with the same name.

### Expiry

- A room is deleted after **12 hours without any activity**.
- Opening an expired or unknown room code shows a message that the game has ended or doesn't exist, with a button to create a new one.

## Rules summary in the app

- A short summary of the rules, in Finnish, is available at any time, including before joining a room. In the gameplay view it is **not a visible button**: it sits in the drawer so it doesn't clutter the main screen. On the front page it is a link.
- It covers the round flow and the scoring rules, including the special cases.
- Sections that depend on room settings, such as scoring, the hämy's own explanation and the funniest explanation vote, are shown only when that setting is on. Outside a room, everything is shown.
- The text is written in our own words based on the official rules, not copied from the rules sheet.

## Architecture decisions

- **No database.** Rooms are kept in server memory and expire after a period of inactivity. A server restart loses rooms in progress, which is acceptable for short rounds. Room storage sits behind an interface so it can later move to SQLite if needed, for example for persistence or game history.
- **Real-time updates** between players, so the hämy sees submissions arrive and players see scores update without refreshing.
- **Multiple rooms.** Each game is a separate room, joined with a short room code.
- **Server-authoritative.** All game state and rules live on the server. Clients send actions and receive only what they're allowed to see.

## Tech stack

- **TypeScript** throughout.
- **Front end:** React with Vite and plain CSS.
- **Server:** Node with Socket.IO, for rooms and automatic reconnection. The server also serves the built front end, so the app deploys as one service.
- **Shared logic:** the scoring rules are a pure function in a shared module, unit-tested with Vitest. The worked examples in this spec are test cases.
- **Repo layout:** `client/`, `server/` and `shared/`. The old `rappakalja_back/` and `rappakalja_front/` are removed once the new version works.

## Hosting

- **Fly.io**, on a single small always-on machine.
  - Auto-stop must be disabled. A stopped machine would wipe the in-memory rooms and cause cold starts.
  - Exactly one machine: in-memory rooms can't be shared between instances.
  - A region close to Finland, for example Stockholm (`arn`).
- Deploys restart the server and clear active rooms, so deploy when nobody is playing.

## Ideas for later

- **Post-game summary:** an expanded game over screen with the final score, the best-scoring explanations and similar highlights.
- **Marking words as too easy:** let players mark a word they consider too easy, so the marked words can be reviewed later and possibly cut from the list. Rooms are only kept in memory, so the marks need some form of lasting storage.
- **New name for the game:** consider renaming the app to avoid rights issues, since the word list makes it playable without buying the physical game. The name could still be reminiscent of Rappakalja, for example something beer-related.
