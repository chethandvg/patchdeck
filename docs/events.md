# Playing together

One device makes the sound and decides: yours. Friends join from their own phones, linked straight to yours, and play what they pick. There is no server of ours. The messages between the devices are described in [file-formats.md](file-formats.md#the-messages-of-an-event).

<!-- contents -->

- [On your screen](#on-your-screen)
- [On a friend's screen](#on-a-friends-screen)
- [Every phone a speaker (experimental)](#every-phone-a-speaker-experimental)
- [The ground: how devices find and trust each other](#the-ground-how-devices-find-and-trust-each-other)

<!-- /contents -->

## On your screen

**Play together,** at the top, begins it: no form and no question. Nothing of it is loaded and no server is asked before that tap.

- **The code.** A friend who points their phone's camera at it is in at once: whoever can see your screen is in the room. The code lets in only while it is shown, and three minutes after; each time the sheet opens it is a new one.
- **The link,** for a friend elsewhere: **Send a link** opens your device's own way to send, or copies it. Who comes by a link waits until you let them in; their name stands on your screen, with **Let in** and **Not now**.
- **They pick** what to play themselves. If the desk holds another of it, two friends may both have drums. Their letter stands on the part they play, in the row and on your key at the top, and moves with each hit.
- **A friend's own page** (tap their name): **Mute**, **Take it back**, **Send out**, give them another part, **The whole desk** (everything but the loudness), and whether they may keep a recording you give them.
- **Songs they ask for** stand in the sheet with **Find it**, which looks in your list.
- **No internet?** Under **More**: your camera reads your friend's codes, then your screen shows the answer for theirs.
- **Keep others out,** also under **More**, makes a new code and a new link; the old ones lead nowhere. Friends who are in stay.
- **It belongs to the page.** Another desk drops nobody: a part that is not there rests until it is back. **Stop playing together** and leaving the page end it, and each friend is told. With nobody in and nothing sent, it ends by itself a while after the sheet is closed.
- For who adds to it: `src/together.js` is the key and the sheets, `src/event/screen.js` what stands in them, `src/event/event.js` the whole's start and end, `src/event/picks.js` who may pick what, `src/event/parts.js` what other features add.

## On a friend's screen

The code and the link open it in place of the desk; **I have an invite**, on the first screen and in the menu, takes a code or a pasted link too. The person's own desk and songs are not even loaded meanwhile, and are as they were afterwards.

- **What do you want to play?** The parts of your desk, each with who plays it already, **Just listen**, and **Ask for a song**. The friend has a name of an animal until they type one.
- **The part** fills their screen. A hit goes to you for the next beat of its Snap that can still be met, and lights under their finger at once. **Change** brings the choice back.
- **The music:** in the same room it comes from your speaker. A friend elsewhere hears your mix on their own device, a little late, at a level of their own.
- **Coming back:** a reload or a broken link leads back to the same part by itself, for the two minutes their place is kept.
- **Songs and loops** of a whole desk show what you hear of them, name, speed, place and marks, never the song itself.
- **Recordings** you give them come down as a file, and go on where a broken link stopped.

Its files: `src/event/guest.js` and `guest.css` (the page), `hear.js` (the mix heard and its lights), `recordings.js`, `src/link/far-rig.js` and `decks.js` (the host's desk without its sound), `src/qr-view.js` (QR codes on the page), `src/calm.js` (the cross-fade of every large change).

**Not tested:** a phone or any second device, a camera reading these codes, a real MIDI keyboard, and the sound by ear.

## Every phone a speaker (experimental)

The host picks finished music, every phone in the room that wants to gets a copy, and they play it at one moment (`src/event/`; the two screens are the parts `pd-speakers` and `pd-speaker` of `src/event/parts.js`).

- **A guest takes part by its own tap alone,** at its own level, and stops when it likes. Only the host picks, plays, pauses and jumps: the message form has no such message from a guest.
- **What can be sent:** a song of the list or on the desk, or a recording. A live input cannot. The host is told that handing music to others needs the right to do so. The copy is held in memory and is gone when the guest stops or playing together ends; it is written nowhere.
- **The same samples on every device, the host's own included:** 16-bit samples packed with nothing lost, checked by their SHA-256 before they are played (`src/event/pack.js`). Not the file itself, though it is the smallest: each browser's decoder would read it, and those have begun the same MP3 or AAC file at different places ([WebKit 228215](https://bugs.webkit.org/show_bug.cgi?id=228215), [Firefox 1566389](https://bugzilla.mozilla.org/show_bug.cgi?id=1566389), [Firefox 1703812](https://bugzilla.mozilla.org/show_bug.cgi?id=1703812)); not measured here. Measured on the laptop (Node, 22 Dec 2026) with the owner's Genesis render, 308 s in stereo at 44.1 kHz:

  | Form | Size | Every device alike |
  |---|---|---|
  | 16-bit samples as they are | 54.3 MB | yes |
  | the same through the browser's deflate | 45.4 MB (83.5 %) | yes |
  | packed (chosen) | 12.9 MB (23.8 %) | yes, bit for bit; 1.7 s to pack, 0.8 s to unpack |

  Between two pages of one laptop (Chromium, headless, 22 Dec 2026) a made track of 120 s was packed 1.4 s after the press and held, checked and unpacked by the guest 2.0 s after that, 6.8 MB for the 23.0 MB of its samples; over a real Wi-Fi it was not measured. Genesis is quiet and synthetic. Loud music packs less well (white noise at full scale takes 102.7 %), and no commercial recording was measured.
- **In time:** the host's word is "from this time of my clock on, the music is at this place". Each device puts it on the frame of its own engine that will be heard then: through the host's clock as it knows it (with a stated error), its own output's clock, the browser's delay and your offset. After that it follows by bending its speed by at most 0.05 %, 0.9 of a hundredth of a semitone, and jumps only when it has been more than 10 ms off for 0.6 s.
- **How near:** the aim is that no two loudspeakers are more than 20 ms apart. Heard from two loudspeakers, a sound and its late copy are one sound up to 5 to 10 ms for clicks and to 50 ms and more for speech and music ([Freyman, Clifton and Litovsky 1991](https://bhsl.waisman.wisc.edu/wp-content/uploads/sites/114/2017/03/pub_1991FreymanCiftonLitovskyJAcoustSocAm.pdf); [doi:10.3758/s13414-015-0907-4](https://doi.org/10.3758/s13414-015-0907-4)). So music stays one, and a sharp drum may already be heard twice. A device begins only while it can say it is within half of that, 10 ms of the host's time. One that plays goes on up to 15 ms, so that a network a little worse for a moment does not switch it on and off; past that for 0.6 s it falls silent, and joins again once it may. By their own words two phones, both at their worst and on opposite sides, could so be 30 ms apart. Each says why it is silent: the network, an output that looks like Bluetooth and was never checked, an offset found by tapping. The way through the air comes on top: 3 ms for a metre.
- **What a device says of itself** is the most the host's clock can be told wrong by, how unsteady its output's clock is, how far its sound is from its place, and what its offset leaves open. How late the output is stays the browser's word until somebody checks it, and the screen says so. After a sleep, a call, or a change of the output it is silent until its clock is known again, a second or two. A phone whose link goes plays on by itself for 3 s and then falls silent until it is back; closing the speakers meanwhile names it. The host waits at most 1.5 s for the latest device of the room, whatever that says of itself; one that is later joins late by itself.
- **The check:** every device plays a short sweep in turn, no louder than its person set it (one turned down to nothing plays none, and says so). **With the microphone** (the press opens it, and it is closed right after, or at once by **Stop the check**; none is opened while the browser holds the sound back) the host's device hears them all, finds each by correlation, and offers each phone the difference to its own; the phone's person takes it or leaves it. A device that was not heard is named. The host's own output is what the others are compared with, so once it was heard it counts as checked, also on Bluetooth: check again when another phone joins. **By ear:** evenly spaced sweeps are together.
- **The host's desk plays on** beside it: pause its songs yourself.
- **Not tested:** two real phones in one room, any real loudspeaker or microphone, Bluetooth, a real Wi-Fi, Safari, and what a listener hears. Everything measured so far is simulated (five devices over ten minutes: at most 5.2 ms apart), or two pages of one laptop, muted (Chromium: their outputs began within 0.21 ms and stayed within 0.24 ms for ten seconds, by the browser's own figures). The numbers of phones (10 from a standard device, 5 from a small one) are guesses.

## The ground: how devices find and trust each other

`src/link/` holds what playing together stands on: a host and guests who play from their own devices. Its whole interface is described at the top of [`src/link/index.js`](../src/link/index.js); the page loads it only when it is asked for.

- **The host's device alone makes the sound and decides.** Each guest is linked to it directly and to nobody else. A guest sends what a hand does; the host checks it against the guest's role before anything happens. The messages have one form, [`schema/event.schema.json`](../schema/event.schema.json).
- **Finding each other:** through five public Nostr relays run by others, chosen by their public information pages (22 Dec 2026), or with no internet by QR codes both ways. A relay sees each device's network address, the time and the size of what is said; names, addresses in the message and everything else are sealed. A guest leaves the relays once it is linked; the host's device stays on them while it goes on, to hear who joins or comes back, so a relay also sees how many guests were let in and when. A public STUN server (Cloudflare's) tells each device its own address on the internet, and so learns it. The host and a guest see each other's address.
- **What cannot work:** the Wi-Fi of hotels, cafes and campuses often blocks links between devices, and mobile data may. There is no server that carries the traffic in their place: the app then says so.
- **Not tested:** two real devices, a phone, two different networks, any real relay, and Safari. How many guests and listeners a device serves (`guests`, `listeners` in the settings table) are guesses until they are measured.
