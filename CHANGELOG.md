# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Everything since 0.1.0, in short. What each thing does exactly is in [docs/playing.md](docs/playing.md) and [docs/events.md](docs/events.md), what holds it in [claims.yaml](claims.yaml), and every single change in the history of this repository.

### Added

- **One tap is music.** Two songs of the app's own, made on the device, play on one beat; a slider goes from one to the other, and **Blend for me** does it by itself.
- **Play together.** A friend's camera reads the code on your screen, and they are in and pick what to play. A link for friends elsewhere, who ask first. Two phones without internet find each other by QR codes. Their letters move on your desk with what they play. Every phone in the room can be a loudspeaker (an experiment).
- **Your desk:** up to four songs, the drums, the beat, the keys (27 instruments, each with only the notes that fit), a synth, loops, an effect, a microphone the music makes room for, another player, another tab's sound (an experiment), sounds placed around you, a light show on a second screen too, recording exactly what is heard, and a MIDI controller. Each is added and taken away while the music plays, with no click, and your desk is kept.
- **Songs:** kept on the device and played with no network; their speed, beats, key and loudness found on the device; which ones go with what plays; sync, keeping the key, the same loudness, marks, repeats and headphones.
- **Written notes:** what you and your friends play is written down as you play, shown as coloured bars with their names or as sheet music, one part or all together; played again on the desk, printed, and saved as a MIDI file or a notes file. MIDI files from elsewhere open too, and the desk plays them.
- **Notes can be edited:** single notes by finger, mouse, keys or keyboard; bars copied, repeated, taken out, moved and put on the beat; a part's sound; with Undo for everything.
- **The sound workshop:** a recording, a song or a file cut, cleaned of noise and hum, given tone, evened out, with echo or music under it, heard while it is changed, and saved as a new recording at a loudness that is measured.
- **Learning it:** small lessons that check themselves on a practice desk, and a guide in the app and on a page of its own.
- **Your own look:** a body colour made with sliders, which can never be one that is hard to read.
- **For a class, a museum or a shop window:** the visitor mode, and a highest level locked with a code.
- **Yours to keep and share:** a desk, a body colour or a controller's joins, as a file, a link or a QR code.

### Changed

- **The page is made anew for a phone in one hand.** One part at a time, and a row at the foot with the others; on a phone's side and on a computer more stands in sight together. The page never scrolls. What is needed less is behind **More**. The level choice, the edit mode and the forms of the screen are gone.
- **Turned sideways by one key,** at once, for a phone whose own turning is locked; the browser is not asked for its full screen any more.
- **The piano, the cello and the harp are played softly and hard:** new recordings, the piano in stereo, each note at up to three strengths. Tap lower on a key to play it harder; a MIDI keyboard plays them as it is struck. Sixteen notes sound at once, so chords ring on under the next.
- **The instruments are as loud as each other,** and the drum kit and the hand drums are heard over a song: of themselves they were up to 23 dB apart. No pad is far louder than the kick any more (the crash was by 5 dB).
- A tap that follows a quick flick of a slider is never lost.
- **Waiting is said.** A tap on **Play** before the app is there is kept and done, where it was lost; a friend who opens an invite sees at once that their friend is looked for, not a first screen of their own; Play together, the lessons, the colours and the sheet music say that they come. Where the app does not come at all, the page says so and has a key to try again.
- What is done to bars and parts of written notes is seen on the page at once, and a choice in the sound workshop leaves the one between **Before** and **Now** as it is: one listener for pages took every row of choices in a panel for its own.
- **In Safari** the lists to choose from are as high as the keys beside them (they were flat strips there), a press that lasts a little long no longer picks a key's word for copying, and the cards of **Your desk** keep their words inside.
- The length of a WAV, FLAC or MP3 file is read from the file itself, so its speed and key are found even where the browser's player answers late.
- A key that cannot do its work says why in one line on the screen.
- The words are those of a person who plays, not of a DJ: song, mark, repeat, friend.

Nobody has listened to it yet, and no real phone has run it: [what is not tested](docs/how-it-is-verified.md#not-tested).

## [0.1.0] - 2026-12-10

### Added

- Levels 1 and 2 of the desk: one Start tap, decks (load, Play and pause, Cue at the exact place, Unload, the place in the track), the crossfader (smooth and sharp) and the master (level, meter, limiter), in the Moulded look of the design system, with sliders by default and knobs as a choice, four body colours, and the phone, laptop, long and tall forms.
- The rig of the design mock-up as the single truth of the desk, mirrored by the sound engine (web-audio-kit) through its message format; the engine's readings light the desk.
- The track list: add files, a folder or the sound of a video, by picker or by drop; remove one, several or all, never touching the files; kept across visits in IndexedDB, with kept file and folder handles where the browser has them. A track removed from a kept folder stays removed when the folder is read again; adding the file or the folder again brings it back. Kept folders are told apart by the browser (each has its own id), not by their names. A track whose file has left its kept folder, or whose folder cannot be read, says so and offers Pick file. Each row's box has a target as large as every other target.
- The device module: one place and one settings table for everything that differs between devices.
- A web app manifest, a service worker of our own (offline after the first visit) and the screen wake lock while playing. A new version waits until the person taps Update or closes every page of the app; the sound engine's files are fetched when the page loads, so an open page keeps working while a new version arrives. The new version's files are fetched past the browser's own cache, so a host that lets the browser keep a file for ten minutes (GitHub Pages) cannot leave the old page in the new version's offline copy. When the sound cannot start, the page says so in plain words.
- A track whose header says it is clearly longer than a deck holds is refused before the file is read and decoded.
- Lights that follow the music: a cable reads a calmer light than a small lamp, so a long light never flashes with fast music; the Limiter's lamp stays lit for a second after the limiter last worked, instead of blinking with every kick.
- Tests in Node (on the real engine) and in Chromium, Firefox and WebKit (Playwright): every kind of control by keys, mouse, wheel, double click and (Chromium) a finger, with what the engine heard; target sizes; the four body colours; the flashing limits measured frame by frame; a new version arriving while pages are open, served as GitHub Pages serves (max-age=600).
