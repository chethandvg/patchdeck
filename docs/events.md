# Events: playing with others

One device is the host: it makes the sound and decides. Guests join with an invite and play from their own devices, linked directly to the host. There is no server of ours. The messages between them are described in [file-formats.md](file-formats.md#the-messages-of-an-event).

<!-- contents -->

- [The host's screen](#the-hosts-screen)
- [The guest's page](#the-guests-page)
- [Every phone a speaker (experimental)](#every-phone-a-speaker-experimental)
- [The ground: how devices find and trust each other](#the-ground-how-devices-find-and-trust-each-other)

<!-- /contents -->

## The host's screen

**Event** in **Add a module** on the free desk (one at most; no level has it) lets guests play on your desk from their own devices. It makes no sound of its own.

- **Before it starts** the module asks for the event's name and yours (kept on this device), and says in plain words what the servers run by others learn. Nothing of an event is loaded and no server is asked before you press **Start event**. (One other key begins an event: **Begin** of the [visitor mode](playing.md#visitor-mode) with **Visitors may join with their phones** ticked. That one begins again by itself when its page is loaded again, and the app lets in whoever has its code.) **Without internet** starts one that asks no server at all: guests join by QR codes.
- **The invite** is a link (**Copy link**, and **Share link** where the device has a share sheet) and a QR code, also as large as the window (**Large code**). Turning somebody away, removing a guest or **New invite** (pressed twice) makes the invite a new one: the old link leads nowhere, for anybody. While the relays turn your device away the screen says so and why, where they say it.
- **Without internet** a guest opens the invite and shows you QR codes; **Read a guest's code** reads them with this device's camera, and then your screen shows the answer for theirs. It closes by itself once the guest is linked.
- **Who waits** stands in a line with **Let in** and **Turn away**, is said once in words, and makes no sound. Names that look alike get a number, and a guest keeps the name it was let in with. A guest you let in only listens until you say more.
- **Each guest** has a row: what they do, how long a message takes there and back (short, noticeable in a hit by hand, or long), **Mute**, and under **Change** their role (only listens; plays what you hand over; co-host, who plays all but the master), a module or a deck with its strip handed over for some minutes or until you take it back, **May record**, and **Remove**, which asks for a second press. Only the master can be handed to a co-host: the rest is theirs by the role. A press that comes just after a list has moved another row under your finger is not taken, and the list says so.
- **On the desk** a module a guest has carries their name on a tab, and the tab's lamp answers what their hand does there. On a co-host's modules the name shows only while they work one.
- **Take everything back** makes every guest a listener at once. It stands in the module and in the header, beside how many are in and how many wait.
- **Requests** stand by their votes, put in order every few seconds at most: **Played** puts one at the end, **Leave out** takes it off. Under the guests you read who hears the mix and for how many more this device has room.
- **A finished take** has the key **Give to guests** in the recorder's list while an event runs: the sound and its list of what was played (with any credit it owes) are offered to every guest who may record.
- **The event belongs to the page.** Another level, another desk, the module switched off or removed: the guests stay, and **Guests** in the header opens the same screen there. A module a guest has that is not on the new desk rests: nothing they send to it is done, its time runs on, and it is theirs again when it is back; the page says so. **End event** (pressed twice) and leaving the page end it, and every guest is told; while a guest is linked the browser asks before the page goes. The screen stays awake while it runs, and Update waits.
- For who adds to it: `src/event/event.js` is the event, `src/event/screen.js` the screen (loaded at the start), `src/event/parts.js` the list of what other features add.

## The guest's page

An invite link opens it in place of the desk. Whoever has the app open already joins with **Join an event** in the header (a pasted link, or its QR code by the camera); the camera and the pictures of Save and share know an invite too. The person's own desk, tracks and takes are not even loaded meanwhile, so nothing of an event can change them; leaving loads the page again with their desk as it was.

- **Joining:** the page says what the servers of others learn, asks for a name (kept on the device) and then waits to be let in, saying how it stands and what is in the way. **Join with QR codes** needs no internet and asks no relay: this device shows its codes to the host's camera, then reads the host's.
- **What a guest sees follows the role at once:** a player gets the modules handed over, each the desk's own element; a co-host the host's whole desk, with the master in sight and out of reach; a listener what plays, its level, and the requests. A hit goes to the host for the next beat of its Snap that can still be met, and lights under the finger at once. The computer's keys and a MIDI keyboard play a guest's synth or instrument as on a desk (as hard as a key is struck; the pitch wheel does not go to the host).
- **Decks and loopers** show what the host tells of them: title, tempo, key, place, cue points, loop, and a small picture of the track (160 slots a band), never its sound. There is no close-up waveform on a guest's deck.
- **The delay** from the finger to the host's speaker is shown (half the way there and back, and what the host's browser says of its output), with a plain word: up to 40 ms quick, up to 120 ms with Snap, past that only with Snap. Those two limits are guesses for the owner's ear.
- **Listen here** plays the host's mix after a tap, at a level of its own; the three bands light from what is heard. It is late: an echo in the same room.
- **Recordings:** a guest with the right fetches the host's finished recording, with its progress, and gets it as a file. A broken link goes on where it stopped; a page that is loaded again starts over.
- **Coming back:** a reload or a broken link leads back into the place by itself, for the two minutes the host keeps it; after that the page offers to ask again. In two tabs of one browser one of them has the place; the other says so and offers **Use it here**. Leave gives the place up, with a second press.

Its files: `src/event/guest.js` and `guest.css` (the page), `hear.js` (the mix heard and its lights), `recordings.js`, `join.js` (joining from an open page), `src/link/far-rig.js` and `decks.js` (the host's desk without its sound), `src/qr-view.js` (QR codes on the page), `src/calm.js` (the cross-fade of every large change). Other features add to the page through `src/event/parts.js`.

**Not tested:** a phone or any second device, a camera reading these codes, a real MIDI keyboard, and the sound by ear.

## Every phone a speaker (experimental)

The host of an event picks finished music, every phone in the room that wants to gets a copy, and they play it at one moment (`src/event/`; the two screens are the parts `pd-speakers` and `pd-speaker` of `src/event/parts.js`).

- **A guest takes part by its own tap alone,** at its own level, and stops when it likes. Only the host picks, plays, pauses and jumps: the message form has no such message from a guest.
- **What can be sent:** a track of the Library or on a deck, or a take. A live input cannot. The host is told that handing music to others needs the right to do so. The copy is held in memory and is gone when the guest stops or the event ends; it is written nowhere.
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
- **The host's desk plays on** beside it: pause its decks yourself.
- **Not tested:** two real phones in one room, any real loudspeaker or microphone, Bluetooth, a real Wi-Fi, Safari, and what a listener hears. Everything measured so far is simulated (five devices over ten minutes: at most 5.2 ms apart), or two pages of one laptop, muted (Chromium: their outputs began within 0.21 ms and stayed within 0.24 ms for ten seconds, by the browser's own figures). The numbers of phones (10 from a standard device, 5 from a small one) are guesses.

## The ground: how devices find and trust each other

`src/link/` holds what 0.8's Event module stands on: a host and guests who play from their own devices. Its whole interface is described at the top of [`src/link/index.js`](../src/link/index.js); the page loads it only when it is asked for.

- **The host's device alone makes the sound and decides.** Each guest is linked to it directly and to nobody else. A guest sends what a hand does; the host checks it against the guest's role before anything happens. The messages have one form, [`schema/event.schema.json`](../schema/event.schema.json).
- **Finding each other:** through five public Nostr relays run by others, chosen by their public information pages (22 Dec 2026), or with no internet by QR codes both ways. A relay sees each device's network address, the time and the size of what is said; names, addresses in the message and everything else are sealed. A guest leaves the relays once it is linked; the host's device stays on them while the event is open, to hear who joins or comes back, so a relay also sees how many guests were let in and when. A public STUN server (Cloudflare's) tells each device its own address on the internet, and so learns it. The host and a guest see each other's address.
- **What cannot work:** the Wi-Fi of hotels, cafes and campuses often blocks links between devices, and mobile data may. There is no server that carries the traffic in their place: the app then says so.
- **Not tested:** two real devices, a phone, two different networks, any real relay, and Safari. How many guests and listeners a device serves (`guests`, `listeners` in the settings table) are guesses until they are measured.
