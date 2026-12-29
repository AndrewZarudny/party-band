# Fretwise

A local guitar practice app that runs in the browser. You plug your guitar into a Focusrite Scarlett Solo (4th gen).

## Run

```bash
npm install
npm run dev
```

It opens at http://localhost:5173. Use **Chrome**: it supports picking the output device and gives the lowest latency.

### On a Mac

Two commands in Terminal, once:

```bash
git clone https://github.com/AndrewZarudny/party-band.git
party-band/mac/install.sh
```

The installer needs nothing set up beforehand: no Docker and no database (accounts are kept in files in `.cache`). It:

1. uses the Mac's Node.js if it is version 22 or newer, else downloads a copy for Fretwise only into `.cache/node` (from nodejs.org, checked against its checksum, no admin password);
2. installs the app's packages;
3. saves a safety copy of your progress (account, songs, captures, recordings) to `~/Fretwise backups` before changing anything, keeping the 30 newest;
4. brings in `fretwise-account.tgz` if it finds one in the project folder, Downloads or Desktop (see below);
5. builds **Fretwise.app**, with its icon, in your own Applications folder (`~/Applications`) and starts it.

From then on, open **Fretwise** from Applications, Spotlight or the Dock. Opening it starts Fretwise and shows it in its own window, like an installed app: Chrome's app window with no tabs or address bar when Chrome is installed, else your default browser. Quitting it stops Fretwise. To keep the icon in the Dock, right-click it there and choose Options → Keep in Dock. After pulling a newer version, run `mac/install.sh` again.

If the app can't be built, double-click **Fretwise.command** in the project folder: the same Fretwise in a Terminal window (close the window to stop it).

macOS audio is fast in the browser, so on a Mac you can play **through the app's amp** (Direct Monitor off) without the delay Windows adds.

### Moving your account to another computer

On the computer that has your account:

```bash
node scripts/export-account.mjs
```

It writes `fretwise-account.tgz` (your progress, settings, songs and your password's hash; git-ignored, never commit it). Copy that file to the other computer (on a Mac: into Downloads, the Desktop or the project folder) and run `mac/install.sh` there. It is unpacked once, only if that computer has no accounts yet. Then sign in with the same name and password and everything comes back. After that the two computers hold separate copies: what you do on one does not reach the other.

## Setup with the Scarlett Solo

1. Plug the guitar into **Input 2** (the jack on the right) and press **INST**.
2. Pick how you hear your guitar:
   - **Through the app's amp** (its tones and effects): turn **Direct Monitor off**, otherwise you hear the dry guitar on top of the amp sim.
   - **With no delay** (best on Windows, where browser audio lags): headphones in the Scarlett, **Direct Monitor on**, and untick **🎸 → Tone → Hear amp**. The app remembers that choice on this computer. You hear your guitar straight from the Scarlett; the band, the click, scoring and lessons work as usual. Run **Tap In** again after switching.
3. In the app, click **Connect guitar**. It finds the Scarlett on its own, reads input 2, and sends sound out of the Scarlett's headphone and monitor outputs.
4. Turn up the Scarlett's gain knob until its halo flashes green when you strum hard, but never red.
5. If notes aren't picked up, open **🎸 → Input** and play. You'll see a meter for each input, the note the app hears, and a message saying what's wrong (no signal, wrong input, too quiet).

## AI teacher (coach notes)

The coach in Lessons is written by Claude through Claude Code on this computer, on your Claude subscription (no API key). Click **AI teacher** at the top of the app, then **Sign in with Claude**: the Claude sign-in page opens in your browser, and the app notices when you're done. If the page shows a code instead, paste it into the app. It's the same sign-in Claude Code uses in the terminal. Claude Code must be installed ([claude.com/claude-code](https://claude.com/claude-code)).

**Live coach** (🎙 at the bottom right, in every tab): a coach you talk to. It answers out loud after each lesson run and each judged run in Learn a song (from the app's measurements: score, timing, the hardest bar), and you can just ask it things. It hears you through Chrome's speech recognition on the Mac's own microphone (not the Scarlett), opened with voice processing off, so your amp isn't turned down while it listens. It stops listening while anything plays, and has Mute, Stop and End. Ask it to "go again", "slower", "loop bars 3 and 4" or "next" and it does it. Your spoken questions go to Google to become text (the guitar never does); replies come from Claude Haiku through Claude Code, in about 3 seconds. The voice is the Mac's best English one: a Premium or Enhanced voice (System Settings, Accessibility, Spoken Content, the ⓘ next to System voice) sounds much better.

## Find a song (AI search)

Click **🔍 Find a song** and describe the song any way you like, e.g. "the solo from Hotel California". Claude works out which song you mean and searches Ultimate Guitar and Songsterr for Guitar Pro versions you can download. Open one and click its download button. Fretwise watches your **Downloads** folder and imports new Guitar Pro files automatically.

AI search, like every AI feature, runs through Claude Code on this computer (see **AI features** below). Without it you still get direct search links.

## AI features

Every AI feature runs through **Claude Code on this computer, on the newest Opus it offers, on your Claude subscription**: no API key and nothing to pay per call. Sign in once with **AI teacher** at the top.

| Feature | What Claude does | Typical time |
|---|---|---|
| 🔍 Find a song | Works out the song, up to 3 web searches on Ultimate Guitar and Songsterr | ~15–30 s |
| ✨ Get original tone (🎸 panel) | The recorded rig, up to 4 searches on tone3000.com for matching captures | ~20–30 s |
| Set up a song, ✨ Arrange lyrics (Songs tab) | Chords and sections from Ultimate Guitar; lyrics onto the sections | ~10–30 s |
| Coach notes (Lessons) | A short note from your practice numbers | ~10 s |

Claude Code runs headless with only the web search tool (no other tools, none of your projects' settings, nothing saved), and its answers come back as JSON checked against a schema. Links are kept only when they really came back from a search. The same question is answered from `.cache/ai-results.json` for 60 days, instantly. The live coach uses Haiku for speed (about 3 s a reply).

Downloading a capture from TONE3000 is separate: it needs a TONE3000 client ID (the 🎸 panel asks for it the first time), TONE3000's own key, not Anthropic's.

Without Claude Code the app falls back to the Anthropic API when `.env.local` has `ANTHROPIC_API_KEY` (or after `ant auth login`); then the AI buttons show a cost estimate and the actual cost, logged in `.cache/ai-ledger.json`.

## Learn a song

- On Ultimate Guitar, open a tab and click **Download Guitar Pro**. Drop the file into the app (`.gp`, `.gp5`, `.gpx`, `.gp7` and MusicXML work).
- Songs stay in your library, saved in the browser's IndexedDB.
- The tone is picked from the track's instrument and the artist. Adjust it, then click **Save tone** so the app remembers it for that song and track.
- **Wait for me** pauses on each note until you play it. **Mute my part** plays only the backing tracks. Drag across bars to loop them.

**Levels** (one per part of the tab, then the whole song) are how you learn it:
- Each part button shows its best pass (or last run) and which way the last two runs went, for example *Chorus 78% ↑*.
- **Auto speed** (on by default): a passed part plays its next round 5% faster, a run with under half the notes 10% slower (not under 50%). The note says so, along with your last runs ("Your last 5 runs: 58% → 72%").
- After a rough run, **Loop bars 14–15 slowly** loops the bar where you missed most, and the one after it, 15% slower.
- **Practise the weakest** jumps to the part that needs it most (lowest recent runs, not passed well yet).
- **Try band-ready** sets up the attempt that finishes a song's path: the whole song, full tempo, your part muted so the band plays around you, a count-in. 85% of the notes in one run makes it band-ready.
- **Next part ›** (or the next foot pedal) moves on; the main pedal plays and pauses.
- When your Then & now piece is a part of this song, **Record this month's take** records it as you play along.

Every judged run is kept per song (the last 300). The Lessons song path shows this week's progress ("Solo: 60% → 78% this week"), and the coach's notes and weekly review read it. Note: Learn a song judges which notes you hit, not their timing. The track plays from its own audio clock, which can't be lined up exactly with the guitar input, so a timing number would be guesswork.

## Jam

1. **Tonight's band → Edit band.** Add each player with their instrument (electric, acoustic, keys/synth, bass, drums). Mark yourself as **me**, the player the app listens to.
2. Pick a key, scale, progression (or type chords like `Am F C G`), tempo and **feel** (pop/rock, ballad, blues shuffle, funk, reggae).
3. **Solos:** fixed, or rotating every 1/2/4 rounds. Set a player to "Never solos" to keep them on rhythm.
4. Read **The plan** line out to the band, then press **Space**.

Each player gets a card for the current chord:
- **Guitars:** chord box (open or barre) with the next chord beside it, plus a strum pattern with a moving playhead. Electric players also get a lighter top-string triad option.
- **Keys:** keyboard showing the right-hand chord (voiced to move smoothly between chords) and the left-hand root, plus the rhythm.
- **Bass / drums:** note pattern and beat grid.
- **The soloist:** scale, the target notes for this chord and the next, and a tip. When the soloist is you, the phrase guide and fretboard below follow what you play.

**Backing track:** turn on **Backing track** and press Space. You get one bar of count-in clicks, then drums, bass and electric-piano chords play your progression in the chosen feel (with swing for the blues shuffle). By default it plays only the parts nobody in tonight's band covers (e.g. drums + bass when you have a keys player). Click a part to switch it on or off; the slider sets the volume. It follows the chord strip, including manual ←/→ changes.

**Real band / Synth:** the backing band (in Jam and in Lessons) plays recorded instruments by default: an acoustic drum kit, a Jazz bass and a Wurlitzer electric piano, with timing and accents taken from real drummers' grooves for each feel. Next to the backing controls (or under **Guitar & tone → Backing band**) you can switch to **Synth**, the older built-in sounds. The choice is remembered on this device.
- The samples (about 4 MB, 180 Ogg files in `public/samples/band/`) load the first time the band plays, which takes well under a second locally. Until they are decoded, and in browsers that can't play Ogg Vorbis (older Safari), each part plays the synth sound instead, so the band is never silent.
- Beat 1 of every bar is exactly on the grid. The other hits are pushed or pulled by at most 15 ms to follow the drummer's feel, for example a laid-back ballad or the swung "a" of the blues shuffle. Tempo, speed (0.7×, 0.85×), chords, part switches and lesson scoring work exactly as with the synth.
- Credits: the e-piano samples (Greg Sullivan, CC BY 3.0) and the groove data (Magenta Groove MIDI Dataset, CC BY 4.0) require attribution. It is shown under **Guitar & tone → Backing band → Credits** and in [CREDITS.md](CREDITS.md). The drums and bass are CC0.
- To rebuild the samples or grooves from the original packs, see [scripts/samples/README.md](scripts/samples/README.md). The code is in `src/audio/backing.ts` and `src/audio/sampler/`.

Keys: `Space` start/stop, `←`/`→` change chord (turn off Auto-advance to follow the band by hand), `N` new phrase. Foot pedal: the main pedal starts and stops the band (or works the looper while it's open), the next pedal asks for a new phrase.

**After each jam** a summary shows the time, the notes you played, how many were chord tones, scale notes or outside the scale, the phrases you played and one pointer for next time, against your last five jams. While the band plays, the app also times your pick attacks against its beat (as in Lessons, corrected by your Tap In sync; swung off-beats and 16ths are left out) and says when you were 20 ms or more ahead of it (rushing) or behind it (dragging). The jams are kept (the last 60) and go into the coach's weekly review.

**Phrases: Made up / From your songs.** From your songs uses licks from your own song parts that fit the scale you're jamming in, ending on a chord tone when one does; with none that fit, it says so and makes them up.

**Your goal song** (the goal in Lessons): **Jam over its chords** once it's set up in Songs (from its tab).

**Live coach in Jam**: it hears each jam's summary, and you can ask it to start or stop the band, go slower or faster (5 BPM), give a new phrase or move to the next chord.

**Looper with the band**: with the band playing, a Bars loop starts on the band's next downbeat at its tempo and stays in time with it (no extra click). **Keep as a take** saves the loop to Record yourself.

### Songs tab

Songs live in their own top tab, **Songs**; **Jam** is for free jamming with your own progressions. Both share the band, the live session and the backing.
- **Set up** a new song with AI, or pick one from **Our songs**: every song you've set up, with its form edits, lyrics and recording.
- A **progress bar** shows the whole song by section (solos in green), with elapsed/total time, on your screen and every phone. Click a section to jump there (with the recording, the record jumps too).
- A song **stops at its end**: after the last section, or when the recording finishes. Everyone's screen shows "🏁 End of song". Free jams keep looping.
- **◀ / ▶** step a section: ◀ goes back to the start of this section (twice: the one before), ▶ to the next one. ▶ is also the **next pedal**.
- **🔁** loops the section playing until you click it again. The band goes round without a gap (with the recording, the record jumps back). Jumping with ◀ / ▶ or the bar moves the loop along.
- Each song in **Our songs** says when it was last played and how often to the end, how far **your part** is in Learn a song (**🎸 band-ready**, or parts passed; matched by title), and marks **🎯 your goal song**.
- **📝** keeps the band's notes on a song (the tricky bit, who sings what, a capo). They show under the song.
- **To rehearse** lists songs never played, never played to the end, or not played for 2 weeks. **▶ Rehearse back to back** plays them as a set; with **★ Favourites** shown, **▶ Play the favourites back to back** does the same.
- In a **set**, a bar shows where you are and what's next. When a song ends, **▶ Load** (or the next pedal) brings up the next one; press Start (the main pedal) when everyone's ready. **Skip to it** and **end the set** are there too.
- **📄 Full song** (next to Form and Lyrics) opens the whole song on the right: every section in playing order, the words with the chords written over them the way chord sites show songs (as the band plays them, transposed too), and chords bar by bar where nobody sings. Without pasted chords, each chord sits over the word sung when it comes in. The section playing now lights up and stays in view; click a section to jump there. Point at a chord (or tab to it) to see how to hold it: its chord box with finger numbers, and where to barre. It stays open until you close it.
- **🎸 Chords from Ultimate Guitar** (in 🎤 Lyrics): reads the song's best-rated public Chords version on Ultimate Guitar (most liked, weighed by votes; pick another version from the list), with its words and the chords over them, puts its parts on the song form ([Instrumental] on the solo; a part the form has no place for goes with the next one) and leaves guitar tab lines out. UG's “Official” versions are part of its paid Pro plan, so they aren't used. A sheet written for a capo has its chords moved up to how the song sounds (Capo field). Then it works like a pasted chord sheet, below.
- **Chords from a chord site**: in 🎤 Lyrics, paste a song copied from AmDm or Ultimate Guitar with the chord lines over the words. The chords stay with the words, at the letter they were over (H is read as B), and with **🎸 The band plays these chords** ticked the band plays them instead of the chords it had (the ones the app found on the record, or the AI's), each coming in on its word and timed by the words' sync; the song's key is worked out from them too. Sections with no chords written keep theirs.
- **After a song**, a card says whether you played it to the end or which section it stopped in (and suggests looping it). With your guitar connected it adds how your notes sat against the band and your timing. The live coach hears about it as a band song.
- The **weekly review** and the coach note know the week's rehearsals: plays per song, to the end or not, and what's due a rehearsal.
- **History** logs every play: when, how long, whether you played it to the end, with or without the record, and who was in the band, with **▶ again**.

### Play a song together

In **Jam**, type a song in **Play a song** (e.g. "Wonderwall Oasis") and click **Set up** (~$0.02 with Haiku 5.5; free when asked again). You get a preview: key, tempo, feel, capo on the original (chords are shown as they sound), the form (Intro → Verse → Chorus…) and each section's chords. Click **▶ Play this song** and the jam runs through the song's form: the chord strip shows the current section and what's next, chords last as long as in the song, and the backing follows. Solos happen in the song's solo sections (rotating per solo section), with a countdown on the phones. **back to free jam** returns to your own progressions. Chords only, no lyrics.

### Singer (🎤 Vocals)

Anyone can join a live session as **🎤 Vocals**. While a song plays, the singer's phone shows the current section's words in large text, the section name, a countdown to the next section ("Chorus in 2 bars") with its first lines, and the key and current chord. To add the words, click **🎤 Lyrics** next to the playing song: **🔎 Find lyrics** opens the song on Genius, copy the lyrics there, then **📋 Paste**. Headings like `[Verse 1]`, `[Chorus]`, `[Guitar Solo]` put each part in the right place (a chorus written once fills every chorus). Without headings, or with messy text, **✨ Arrange with AI** (automatic after Paste, ~$0.0002) maps your lines onto the song's sections: the AI returns only line numbers, so it never writes lyrics, and nothing of the text is stored in the AI cache. Check the preview and **Save lyrics**. The app doesn't fetch or generate lyrics itself; they stay on your Mac and your band's phones.

### Play along with the original recording

Next to a playing song, **🎧 Add your copy of the song** (an MP3/M4A you own) once. The app finds the record's tempo and first beat (tested to within a few ms, with almost no drift over a 4-minute song) and, with **Play with the recording** on, plays it through the speakers instead of the synth backing. Chords, sections, solo countdowns and the singer's words follow the record. If the chords sit a beat off or feel slightly early or late, use **◀ beat / −20 ms / +20 ms / beat ▶** while it plays; it's remembered for the song. The file stays in this browser only.

### Set a song up from a tab (best, and free)

In **Songs**, **🎼 From a tab** lists the Guitar Pro tabs in your Downloads (or choose any `.gp/.gp5/.gpx` file). The song is built from the tab itself, on this Mac, with no AI cost:
- the tab's own section names and exact bar counts (repeats played out), and its tempo
- the chord in every half bar: the tab's chord names when it has them, otherwise worked out from all the parts' notes
- the key, from every note in the tab
- each section's strum pattern and technique, from the guitar part that strums most there
- the words, when the tab's vocal track has them, timed word by word for the singer's karaoke. When the vocal track has the melody but no words, words you paste with 🎤 Lyrics land on its sung phrases. Words you pasted for the same song before are kept.

The preview shows all of this before you use it. Tempo changes inside a tab aren't followed (the song plays at the tab's first tempo).

**Another key for everyone:** **Key − / +** next to the song's name moves the song up or down by half steps (up to 6 either way). Every chord, the key, the solo scale and the backing band change, on your screen and on everyone's phone, and the song remembers it. Going up, guitarists can also keep the original shapes with a capo on that fret (the hint says which). **original key** goes back. The record stays in its own key, so lower or mute it when you play in another key.

**The record's volume:** the 🔊 slider in the recording bar sets how loud the record plays, and 🔇 mutes it. Both work live in the middle of a song, and the volume is remembered.

**Favourites:** ☆ next to a song in **Our songs** stars it. Starred songs stay at the top of the list, and **★ Favourites** shows only them.

### Analyse the recording (chords, bar lines, section lengths)

With a recording added, **🔬 Analyse** listens to it in the browser (a fraction of a second to a few seconds) and finds where bar 1 is, the chord in every bar (major/minor), and where the music changes. It then fits the song's form (Intro, Verse, Chorus…) onto the record, so each section gets its real length, including verses of different lengths. The review shows each section's measured length against the current one, a chord chart, and how well the set-up chords agree with the record. It also names the **key** the record's chords point to and compares it with the set-up's. If it's the relative key (G major against E minor: same notes) it says so and leaves the set-up alone. If it's a half step off, the record is probably tuned down or up. Apply the lengths (recommended) and, optionally, the key heard and the record's own chords. Sections that sound identical (same chords, same energy) can't be told apart; fix those in ✎ Form.

### Karaoke for the singer

The singer's phone shows the current line large, with a fill sweeping across it as it's sung, the previous line dimmed and the next lines coming up. The next line shows early, and in the bar before it starts it lights up blue with four countdown dots, one per beat, so the singer comes in on time.

**Words for the players too.** Every instrument card (on your screen and on bandmates' phones) shows the current line small, with the next one and its countdown underneath, so everyone knows where the song is. **hide words** on any card hides them on that device; **🎤 show words** brings them back.

**Auto-sync to the recording (best).** With the song's recording added and the words pasted (in the order they're sung), **🤖 Auto-sync to the recording** in the sync panel finds when every word is sung: a local helper separates the vocal from your recording (Demucs) and lines all your words up with it in order, over the whole song (WhisperX's models with a CTC forced aligner), so it works even when the song's sections don't match the record yet, the same method the Nightingale karaoke app uses. The singer's screen then follows the record word by word. It takes about a minute per song (results are kept), runs only on this Mac, and the language is picked from the words (change it in the menu if needed). Re-tap any line that's off.

**How the timing works.** When each word is sung, in seconds of your recording, is the one source of truth. The karaoke, where each part of the song starts (its section lengths) and the chords written over the words all follow from it on the record's beat grid. Each sung part starts on the bar of its first word (a word on the last beat of a bar counts as a pickup into the next one); intro, solo and outro share the bars in between by their usual lengths. Words the aligner isn't sure of are left out and filled in between the sure ones. Editing the words, or loading them from Ultimate Guitar, keeps each word's time with that word, so a new line split doesn't lose the sync. While the record plays along, the tempo is the record's (the BPM slider is locked), so nothing drifts. 🔬 Analyse's section lengths, if you apply them, replace the ones fitted to the singing.

**A chord sheet's song parts.** With a sheet that has headings (UG's [Verse] [Chorus] [Instrumental]…), 🎤 Lyrics offers **Song parts in the sheet's order**, on by default for Ultimate Guitar: the song's form follows the sheet (a third verse after the solo gets its own place), keeping the song's intro and outro at the ends; a part the song has no section for gets one, with the part's chords.

One-time setup of the helper (about 2 GB, plus about 0.4–1.2 GB per language's alignment model on first use), already done on this Mac:

```bash
brew install ffmpeg
python3 -m venv .cache/align-venv
.cache/align-venv/bin/pip install -r server/align/requirements.txt
```

**Sync the words once per song.** Until then each section's lines are spread over it by guesswork. In **Songs**, open **🎤 Sync the words to the song**, play the song (with the recording if you have it) and tap the big button or press **Enter** the moment each line starts; **Backspace** undoes. Taps just before a section starts (pickups) are fine. Click a section on the progress bar to redo just that part. **Save timings** stores them with the song, so they stay right at any tempo and reach every phone in the session.

## Record (build a whole song)

The **Record** tab puts a whole song on a timeline, against the bars.
- **Pieces**: drag one onto a track, or press **Add** to put it at the playhead. They are your saved loops (My loops, from the Gig tab), the drum beats (made at the song's tempo), the built-in sounds, the recordings in Songs, and any audio file. The first loop or recording sets the song's tempo.
- **Clips**: drag to move, drag the edges to trim, drag a loop's right edge to repeat it. `S` splits at the playhead, `⌘D` duplicates, `Delete` removes, `⌘Z` undoes. Each clip has its volume, fades and Repeat; each track its volume, mute and solo. Hold Option while dragging to leave the grid.
- **Sections** (Intro, Verse, Chorus…) run along the top. Moving, duplicating or deleting one takes everything in it along. To put a finished recording in another order: load it, move the playhead, **Cut a section at the playhead**, and repeat.
- **Record guitar** (`R`): four clicks, then your guitar (after the amp and effects) is recorded onto the chosen track with the song playing, placed on the beat using your Tap In sync. Up to 5½ minutes a take.
- **Export WAV**: the whole song, 24-bit stereo at 48 kHz. A mix louder than −1 dBFS is turned down as a whole, never squashed.

Songs and their audio follow your account. Loops and files are copied into the song, so deleting a loop from My loops doesn't change it. Nothing is time-stretched: a loop made at another tempo says so, and can set the song to its own. The code is in `src/timeline/` and `src/modes/RecordMode.tsx`.

## Live jam session (bandmates' phones)

Everyone on the same Wi-Fi as your Mac can follow the jam on their own phone:
1. In **Jam**, click **📡 Start live session**. A 4-letter code, a QR code and a link appear (e.g. `http://192.168.0.244:5173/join/TQ9F`).
2. Bandmates scan the QR code (or open the link), enter a name and pick their instrument.
3. They appear in your band automatically. You still run everything (key, chords, tempo, feel, solos, backing); set their solo roles in **Edit band**.

Each phone shows: big **Now → Next** chord, beat bar and count-in, who's soloing ("🎤 Your solo!"), and their own card: chord boxes + strum playhead (guitars), keyboard voicings (keys), bass line or drum grid, or the scale and target notes when it's their solo. Screens follow a shared clock, so chord changes land on the beat on every device. Phones stay awake where the browser allows it.

**Privacy:** other devices on the network can only join and watch the session. The AI features (your API key), the Downloads import, the TONE3000 relay, starting/ending sessions, and files like `.env.local` are refused to anything but this Mac.

## Use it from phones on your Wi-Fi

On a Mac (or Linux) nothing extra is needed: phones open `http://<computer's Wi-Fi address>:5173`. On **Windows with WSL2** the dev server sits behind WSL's private virtual network, so phones and laptops can't reach it (live sessions and signing in from another device fail) until Windows forwards the port:

1. Start the app in WSL as usual (`npm run dev`).
2. Open **PowerShell as Administrator** (right-click > Run as administrator) and run, from the repo folder (e.g. `\\wsl.localhost\ubuntu-20.04\home\<you>\code\party-band`):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\windows\wifi-access.ps1
   ```
   It finds WSL's current address, forwards port 5173 on this PC's Wi-Fi/Ethernet address to it (`netsh interface portproxy`), adds a Windows Firewall rule for TCP 5173 on **Private** networks only, and prints the address to open, e.g. `http://192.168.10.171:5173`. Add `-Distro ubuntu-20.04` if the app doesn't run in your default WSL distro.
3. On the phone (same Wi-Fi), open that address. Live sessions work too: the script saves this address (in `.cache/lan-hosts.json`), so the session's link and QR code point to it. Restart a running live session after running the script.
4. On the PC itself keep using `http://localhost:5173`: that's how the app knows you're the host. The PC opening its own Wi-Fi address is treated like any other guest.

Notes:
- **Run it again after every reboot** (or `wsl --shutdown`): WSL gets a new address each time and the old forwarding then points nowhere. Also run it again if the PC's Wi-Fi address changes.
- If the script says your Wi-Fi is a **Public** network, the firewall still blocks phones. For your home Wi-Fi, set it to Private: Settings > Network & internet > Wi-Fi > your network > Network profile type > **Private**.
- To undo everything: `powershell -ExecutionPolicy Bypass -File .\scripts\windows\wifi-access.ps1 -Remove`.
- Guests stay guests: forwarded devices reach WSL from the Windows gateway address, never from `127.0.0.1`, so they get only live sessions and accounts; AI, Downloads and the TONE3000 relay remain this-computer-only.
- All forwarded devices share that one gateway address, so the server can't tell phones apart. Account limits for it are counted for everyone together: 15 new accounts per hour and 40 wrong passwords per 10 minutes (8 per player name still applies) before sign-in pauses for a while. With mirrored networking (below) each phone keeps its own address and gets the normal per-device limits (3 new accounts per hour, 8 wrong passwords per 10 minutes).

**Alternative, no rerun after reboot: WSL mirrored networking** (Windows 11 22H2+). WSL then shares Windows' own network addresses, so phones reach the dev server directly:
1. Create or edit `%UserProfile%\.wslconfig`:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
2. In an Administrator PowerShell, allow the port (Private networks only), and let Hyper-V's WSL firewall accept inbound connections:
   ```powershell
   New-NetFirewallRule -DisplayName 'Fretwise dev server (TCP 5173)' -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
   Set-NetFirewallHyperVVMSetting -Name '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -DefaultInboundAction Allow
   ```
3. Run `wsl --shutdown`, then start WSL and the app again. Don't use `wifi-access.ps1` in this mode (remove its forwarding first with `-Remove`).

This changes networking for all your WSL distros (Docker Desktop and VPNs can behave differently), which is why the script uses port forwarding instead.

## Play a song in your tuning

The **Tuning** menu in Song mode shows the song's tuning (e.g. Drop D♭). Choose **Convert to…** to play it in another tuning:
- **Keep the sound (re-finger):** every note keeps its pitch, so it matches the recording and the backing tracks. Notes too low for your tuning move up an octave, doubled notes are removed, and chords are spread across strings near the current hand position.
- **Keep the fingering:** same frets in the new tuning, so the guitar sounds higher or lower than the record and the backing tracks are muted. This is suggested automatically when every string shifts by the same amount (E♭ → E, Drop D♭ → Drop D).

The choice is remembered per song. Choose the original tuning again to undo.

## Tones and presets

Click the **🎸 button** (top right) in any tab to open the tone builder:
- **My tones:** your saved presets (● = uses a real amp capture). **Starting points** are the built-in tones.
- **Bass guitar** (a starting point) makes your guitar sound like a bass: an octave down through a bass amp. Play the bass line on the low strings, one note at a time (chords turn to mud an octave down). The **Octave ↓** knob blends the octave in on any tone; at 10 only the octave sounds.
- **Amp:** a built-in amp model, or a real amp/pedal capture (**NAM**): **Find amp on TONE3000** or **Import .nam**.
- **Cab:** the built-in cabinet, or a cabinet IR: **Find cab IR on TONE3000** or **Import .wav**. Full-rig captures include the cab.
- EQ, gate, delay, chorus and reverb knobs.
- Name it (e.g. "Livin' It Up") and **Save as new**, or **Update** the preset you're editing.

**✨ Get original tone** (🎸 panel, with a song open): finds the recorded rig and real captures of it on TONE3000, checking that each one still exists and has a version the app can play. Click **Use** next to one: a small TONE3000 window opens (sign in once) and closes by itself, then the app picks a version, sets the EQ and effects, saves it as "<song> – original", sets it for that song, and plays it. Amp-head captures can add a matching cab with one more click.

**Downloading on tone3000.com works too:** the `.zip` lands in Downloads and the app loads a playable version (and any IR) into the current tone automatically.

**TONE3000 setup (once):** the first time you click a TONE3000 button, follow the steps to create a publishable key in your TONE3000 settings, add the redirect URI shown (`http://localhost:5173/tone3000/callback`), and paste the key. After that you pick a tone on TONE3000, come back to the panel, choose a version (e.g. a gain setting) and it loads. Tones you pick are kept locally so they work offline. Creator and license are shown. Powered by TONE3000. A `.nam` file that lands in Downloads also goes onto the current tone.

**In Learn a song,** the Tone row picks which preset each part of the song uses (e.g. Clean → your clean preset, Distortion → "Livin' It Up"). With **Switch with the song** on, the app changes tone at the bars where the tab says so. **Save tone** stores the current 🎸 tone with the song part.

Captures run through TONE3000's open-source NAM engine (A2 captures) at 48 kHz.

## Jam phrases

Phrases you've played move to the right under **Earlier**. Pin any phrase (📌) to add it to **My set**. Drag to reorder, click to play, and turn on **Practise my set** to cycle through your set in order.

## Tuner

A needle that highlights the nearest string, for standard, drop, lowered and open tunings (DADGAD, open G/D/E). It defaults to the tuning the open song needs, including after a conversion. The amp is muted while you tune. Down to Drop B. When no note shows, it says why under the dial, with a level meter: no sound on the input (check the cable, INST and gain), the guitar on the other input (one click switches), sound but no clear note, or paused audio.

## Lessons

A path from "I can strum a bit on acoustic" to jamming freely on electric: 36 short lessons in 8 worlds (electric basics and muting, single notes, rhythm, power chords and riffs, the minor pentatonic, bends/slides/hammer-ons, call and response, freestyle over the band). Every world ends with a boss lesson.

- **▶ See it played**: each fortnight of the 12-week plan (on the Lessons home and in the plan) links a YouTube lesson that shows what it sounds like when it's done, from the boogie shuffle in weeks 1–2 to the three-chorus 12-bar jam in weeks 11–12.
- **Your dino, Pebble**, starts as an egg and grows one stage each time you beat a world's boss (9 stages). It reacts while you play. Name it on the first visit.
- **Today's session** (top of the Lessons home) is a 20 or 30 minute set: warm-up, a cold-start test, new material, changes or a mix, ear work, and a jam to finish. Each row is a block that runs until its minutes are played: after every run the main button is **Again** while the block has time left, then **Next** for the next block, and you can move on early. A clean cold start ends its block at once; a slipped one stays open for a few runs with the tab. Jam blocks play several times through in one run (about 5 minutes at most). When the session is done and your daily minutes aren't, the card offers one more block (a jam first).
- **Your own songs in the course.** Put Guitar Pro tab files in a `songs` folder in the project (git-ignored) or drop them into Learn a song. They join your library with artist and title taken from the file name, and open converted to standard tuning. Every part of a song (Intro, Verse 1, ...) becomes a lesson on the runway, placed in a course week under **From your songs**, easier parts first; they open with their week. The daily session adds a 5-minute **Song** block on the next part you haven't passed. In Learn a song, the **Levels** row plays one part on a loop with the count-in on screen and shows how much of it you got right; 70% of the notes at 70% speed or faster passes it.
- **Practice time** on the top bar's ring counts playing, plus the first 30 seconds after a run or skill round (the rest between reps). Sessions are counted per week, not per day; there is no daily streak.
- **Levels and XP** come from real gains only: a first pass, new stars, a first clean run, an earned tempo, cold starts passed and lessons learned. Minutes never pay XP.
- **The runway** reads like tab: one lane per string (high e on top), fret numbers on the notes, scrolling to the gold line. "Nailed it / Good / Early / Late / Missed / Wrong note".
- **Sync first** ("Tap In", 20 s): pluck the open A on each click so the app learns your setup's delay. Do it again after changing audio devices. On Windows this matters, since browser audio there has more delay.
- **Speed** is automatic: a tempo is earned by a clean first run plus two more, then it goes up a few BPM; a first run that isn't clean goes a step down. You can still pick 70, 85 or 100% by hand on a lesson's start screen. **Easy timing** widens the timing windows.
- **No guitar?** "Try with the keyboard": Space plays the expected note, Esc pauses. For testing, `?lessons-autoplay=perfect` (or `sloppy`, `silent`) plays lessons by itself.
- **Listen to: Guitar cable / Microphone** on each lesson's start screen. The cable listens to the Scarlett's instrument input; the mic is for an acoustic or an amp in the room (amp sound off, use headphones). "Hearing: A2" shows what the app picks up. A wrong note shows "heard X, wanted Y" under the runway.
- **After each lesson Pebble says** one or two lines comparing your run with real research and records (tapping-study timing by age, song tempos, guitar legends, dinosaurs). Every line comes from a checked source; **Where's this from?** shows it. Add your age in Settings if you like; "timing age" lines only show to adults.
- Progress is kept in this browser, and in your account when you're signed in. **Settings → Export / Import** also backs it up.

Chords are checked from the sound's note content, so a slightly wrong shape costs some credit but still passes. Strum direction is shown, not judged.

### Skills

**Skills** (top of the Lessons home) has short games, 1–3 minutes each. They count as practice time, give a little XP to your dino (at most 60 a day) and keep your bests and history in your account (`skills-stats`).

- **Find every note**: one note at a time (A first), find it on each string, frets 0–5 to start. A faint hint shows after 10 s.
- **Name that note**: a spot lights up on the fretboard, play it. Get 85% right over 10 or more spots and the board opens up to frets 7, 9, then 12.
- **One-minute changes**: pick two chords (E, A, D, G, C, Am, Em, E5, A5, G5), strum one, switch, strum the other. Each strum is checked against both chords from its note content; clean switches count. A chart shows your best per day for that pair.
- **Inner clock**: two bars of click, then 1–4 quiet bars while you keep strumming on each beat. Each quiet bar shows how early or late you drifted; a steady cycle (last quiet bar within 60 ms) makes the next gap a bar longer.
- **Ear training**: the app plays 2 notes on the open strings, then longer phrases in the A minor pentatonic box at the 5th fret. Play them back; two right in a row adds a note.
- **Record yourself**: record your guitar sound (after the amp and effects), with or without the band, and listen back. The last 5 takes and their notes stay in this browser only.

No guitar connected? Every game takes keys instead: Space for a right answer or a beat, X for a wrong one, S to skip, R to hear a phrase again, and note buttons in the note and ear games.

## Kids mode

The **Kids** tab is a guitar course for a child of about 8, on the whole window: five planets (strings, beat, first fingers, songs, one-finger chords), 20 lessons of 3 to 5 minutes. It listens to a guitar on the cable or in front of the microphone, or is played by tapping the screen. Nothing can be failed: finishing a lesson gives one to three stars, and a finished planet a band-mate sticker.

Its progress and minutes are kept apart (key `kids-progress`, saved with the account); playing there never counts in your practice time, lessons or skills. To leave, hold the **Grown-ups** button: that page also shows the child's week and can open all lessons. Code: `src/kids/`, `src/modes/KidsMode.tsx`.

## Practising

How a practice day works, and what the app does with how you play.

**The Lessons home**, top to bottom: today's plan with its **Play** button, then (after the session) **How was today?**, the coach's note, the weekly review, your song goal, Then & now and your closest third star.

**Today's plan** adapts to you:
- **Warm-up**: the lesson where your timing leans most (you rush or drag it by 30 ms or more), with a cue for that direction; else your top trouble spot; else an easy one.
- **First tries** (cold starts) show what the lesson asks, your last first try and your best. Stuck in the run? **Peek** shows the tab for 3 s.
- **Review brake**: when 3 or more lessons fail their first tries, new lessons wait; the home screen names them and says how many more must pass. A first try at the 2-star mark counts as passed.
- **Plateaus**: 12 runs without a new best rests a lesson from mixed practice for 3 days, and its page suggests what to change.
- **Song block**: your goal song first; parts you haven't passed, then each part with the song in Learn a song. Song parts you've earned join mixed practice and come back for first tries.
- **Loop jam**: long jams give 8 minutes to jamming over your own loop (the looper set to 2 bars at the jam's tempo, A and D, the jam's box).
- **How was today?** after a session: too hard and the next session skips new material; too easy and it adds a new lesson. A note goes to the coach.

**After a run**: **▶ Hear bar N** plays your hardest bar as you played it, then as written. Lessons with a timing habit say so on their page and as a cue while the run starts.

**Your songs** each have a path: learn the parts, play each with the song (Learn a song levels), the whole song, then **band-ready**: one run of the whole song at full tempo with 85% of the notes. Hover a song for the steps and where it still breaks. **Your goal**: a song and a date; the card shows ahead, on track or behind, and the plan works on it. Drop-tuned songs (Drop D, C♯, C) become lessons too, played in Drop D: **Open the Tuner** has the tuning ready.

**Weekly review**: on the first visit of a week the coach looks back at last week (what improved, what's stuck, your check-ins) and names two focus lessons; mixed practice puts them first all week.

**Then & now**: pick a short piece; once a month record a take of it (kept in this browser). From the second month play the first and the latest back to back.

**Ear training** can use licks from your own songs (**From your songs** in Call and response).

**Looper** (Jam tab): **Free** (press to start, press again to close the loop) or **Bars** (a count-in, then exactly that many bars, on the beat). Overdub layers, Undo, Stop / Play, Clear, and **Keep as a take** (saved in Record yourself). Overdubs line up using your Tap In sync.

**Voice** (Gig tab, under the looper): `A` records the microphone for up to 10 minutes while the loops play. Takes are 24-bit / 48 kHz mono WAVs with the browser's call processing off; they follow your account, play back in time with the loop, and can go on a pad or be saved as a file. To loop a phrase, switch a looper track from Guitar to Voice. The mic is separate from the guitar input (on a two-input interface, pick Input 1 or 2). If the voice sits early or late on the loop, move Timing. Wear headphones, or the mic records the loops too.

**Foot pedal**: a Bluetooth page turner. Page Down is the main pedal (Start, Again, Play, Record / Overdub, Play / Pause in Learn a song), Page Up the next (next step, next pair, next part, Peek during a run, Stop / Play on the looper). On a MacBook: fn + ↓ and fn + ↑. Teach it other keys in Lessons, Settings, Foot pedal.

## Accounts

**Sign in** (top right) to keep everything in an account: songs and tabs, recordings, tones and presets, history, band, lyrics and timings, phrases, and lessons. Sign in from any browser on this computer, or from a device on your Wi-Fi, and it's all there.

- Accounts live on this computer only: in MariaDB when it's set up (below), else in `.cache/accounts.json` and `.cache/accounts/` (git-ignored). Passwords are stored as scrypt hashes. On the Wi-Fi the connection is plain http, so use a password you don't use anywhere else.
- Changes save about a second after you make them; offline changes go up when the app can reach the server again. A green dot by your name means everything is saved.
- Signing in from a browser that already has guest data: the account's data wins, and the guest data is kept in a local backup. Signing up keeps what this browser has.
- Signing out clears your data from this browser (it stays in the account). Audio devices, latency sync and the theme stay with the browser.

### Database (Warden + MariaDB)

The browser stays the working copy and syncs to the server; MariaDB is where the server keeps accounts, ready to move to a host later. Without it, the server uses the JSON files as before.

1. Run `scripts/db-setup.sh` (needs [Warden](https://docs.warden.dev) and Docker). It starts MariaDB 11.4 on `127.0.0.1:3316` (this computer only), writes passwords to `.env` and `FRETWISE_DB_URL` and `FRETWISE_TEST_DB_URL` to `.env.local` (both git-ignored), and creates the tests' database `fretwise_test`. Safe to run again: it keeps the passwords and data.
2. Restart `npm run dev`. The log says `[accounts] using MariaDB`. On the first start with an empty database, the accounts in `.cache/accounts.json` are copied in once (the files stay as they were).

- **In MariaDB**: users and password hashes, sign-in tokens (hashed), every saved setting and list (key/values), and the details of songs, captures and recordings.
- **On disk**: the files themselves (tabs, recordings, captures) in `.cache/accounts/<id>/content/`, stored once per content hash. Back that folder up too.
- **Backup**: `warden env exec -T db sh -c 'mariadb-dump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction "$MYSQL_DATABASE"' > fretwise-backup.sql` (run from the project folder).
- If MariaDB is stopped, account requests answer "try again later" (the app keeps your changes and retries); everything else keeps working. It reconnects by itself.
- Guests (not signed in) keep their data in the browser only. Signing up takes it into the new account; signing in to an existing account keeps it in the browser's local backup (see above).
- Tests: `FRETWISE_TEST_DB_URL="$(grep '^FRETWISE_TEST_DB_URL=' .env.local | cut -d= -f2-)" npm test` also runs the account tests on MariaDB (they empty that database each run). Type it as is: the password comes from `.env.local`, so it never lands in your shell history.

## Theme

The top bar's toggle picks **match device**, **light** or **dark**. Both themes are tuned for long practice: softer text contrast than pure white on black, desaturated note colours that stay distinct for colour-blind players, and larger text.
