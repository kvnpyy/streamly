# Changelog

All notable changes to [Streamly](https://iptvwebplayer.org) are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Also published at **[iptvwebplayer.org/changelog](https://iptvwebplayer.org/changelog)**.

---

---

---

---

---

---

---

---

---

---

---

---

## [0.16.3] — 2026-12-25

When your IPTV provider reports an expired subscription, playback shows a clear message instead of a black screen.

### Fixed
- Live TV, movies, and series now explain that your subscription expired (with the expiry date when the provider sends one), **Check again** (once per session) to re-verify with your provider, and a link to try another provider at iptvwebplayer.org.
- M3U playlist URLs that point at a static file only are unchanged. A failed account check does not block or delay healthy playback.

## [0.16.2] — 2026-12-23

Live TV on computers and phones no longer reloads the stream when nothing is actually frozen.

### Fixed
- After you paused and resumed a live channel, or just as one was starting, Streamly could mistake that moment for a frozen picture and reload the stream. It now waits until the picture has been stuck for 3 seconds.
- Real freezes still recover on their own. Smart TVs work as before.

## [0.16.0] — 2026-12-19

The homepage now shows real Streamly screenshots, and there are new pages for Xtream Codes and M3U playlists.

### Changed
- The homepage title, description and intro now cover free online, browser and web app IPTV players, with a device compatibility section and an expanded FAQ.
- The homepage hero and a new showcase section use real screenshots of Streamly: the Live TV channel list, the Movies library, playback in the browser, and TV mode.

### Added
- New `/xtream-codes-player` page explaining how to watch Xtream Codes logins in the browser.
- New `/m3u-player` page explaining how to play M3U and M3U8 playlists online.
- Both new pages are listed in `sitemap.xml` and linked from the homepage and footer.

## [0.15.8] — 2026-12-19

Live TV on a Samsung TV no longer gets stuck on 502 errors after browsing channels.

### Fixed
- Browsing channels on a Samsung TV sent background pre-load requests, and when one of those failed to reach your provider, Streamly locked out that provider for 60 seconds. Every real playback request from the TV was then rejected with a 502 error, and moving to another channel restarted the lockout.
- Failed pre-load requests no longer start that lockout, and TV browsers no longer pre-load channels while you browse. Live TV on the TV now tries your provider directly.

## [0.15.7] — 2026-12-19

Live TV no longer fails on a Samsung TV after watching on a laptop, and Trending on TV follows TMDB, your category visibility and safe mode.

### Fixed
- Closing the player on a laptop could leave the server's live stream running for up to 45 seconds, which used up your provider's single connection and made Live TV fail on a Samsung TV. Closing the player now frees that connection right away, and TV browsers get TV-specific error guidance instead of the desktop Chrome message.
- Trending on TV now matches what is on air against TMDB trending titles first, and only falls back to on-air scoring when fewer than 3 titles match.
- Trending on TV now respects Settings category visibility, safe mode and the parental lock, so hidden or adult categories no longer appear there.
- Trending on TV no longer lists shows that have already ended.
- When a live TV provider blocks our server, the player now explains that instead of spinning, and fails faster on repeat attempts.

## [0.15.5] — 2026-12-13

Live TV now respects Settings → Category visibility everywhere, not just in the category list.

### Fixed
- After you unchecked categories in Settings → Category visibility, the Live TV home still showed every category and "All" still listed channels from every category. The category rows, the "All" channel list and the TV guide now only use the categories you kept.
- Searching Live TV and the on-air guide search from the Live page only look inside the categories you kept. The main Search page still searches every category.
- Clearing your picks (or choosing every category) shows everything again.

## [0.15.4] — 2026-12-13

Category visibility now follows your account, so a change on your phone shows up on your laptop.

### Fixed
- Settings → Category visibility was only saved on the device you changed it on. It is now saved to your Streamly account for each playlist and loads on every device you sign in on.
- If a device already had a category selection that your account has never saved, it is uploaded the first time, so moving to a new device does not reset it. After that your account's setting wins.
- Without a Streamly account the setting stays on that device.

## [0.15.3] — 2026-12-12

The player’s “Now” line shows the programme that is actually on, or nothing, instead of the first listing.

### Fixed
- The “Now” line in the player showed the first guide listing whenever the schedule panel was closed, because its clock only ran while that panel was open. It now picks the programme whose times cover the current time.
- When the guide’s times can be read and no programme covers the current time, “Now” is hidden instead of showing a listing that isn’t on. The provider’s “now playing” flag is only used when the listings have no usable times.

## [0.15.2] — 2026-12-12

Settings no longer error on TV-box browsers that turn off local storage, and Outlook link-scanner noise is gone from error reports.

### Fixed
- On some Android TV-box browsers, saving a setting such as TV browsing threw an error because the browser has no local storage. Settings now fall back to memory for the session and never throw.
- Error reports no longer include the "Object Not Found Matching Id" errors that Microsoft Outlook's link scanner causes when it checks links to the login page.

## [0.15.1] — 2026-12-12

Live TV regions now understand category names from any provider, and category labels drop provider prefixes.

### Fixed
- Categories are sorted into regions from a country table that covers country codes, names, aliases and words like Pinoy, Hindi, Arabic and Latino.
- Arabic categories labelled AR no longer land in Latin America, and Caribbean categories are no longer filed under the Middle East.
- Category names show without provider prefixes such as |AS| or |EU|, so |AS| ARMENIA reads Armenia.

## [0.15.0] — 2026-12-12

Big channel lists no longer lose their last categories, and Settings can search and bulk-select categories.

### Fixed
- Providers with more than 18,000 live channels used to lose the categories listed last, so Philippines and other late categories showed as empty. They now load in full.
- Armenia and other Asian countries are filed under Asia, even when the provider labels them with a prefix like AM, AS or EU.

### Added
- Settings > Category visibility has a search box, Select all and Clear all (they act on the categories you searched for), and a count of how many are shown.

## [0.14.7] — 2026-12-08

Movies and series pick up more of the language marks a provider puts on a title.

### Fixed
- A flag, a tag like [EN], or a country such as UK or US now counts as that language, even when it is not at the start of the name. A title like Au-delà stays as it is.

## [0.14.5] — 2026-11-09

Shows start in your language when the browser can play it, and audio and subtitles are easier to find.

### Fixed
- If a show has English and another language in a format your browser can play, it starts on your language instead of whichever track is listed first.
- Audio language has its own button in the player. On movies and episodes, the captions button is always there, and it says so when the video has no subtitles.

## [0.14.4] — 2026-10-28

Fire TV no longer stays zoomed in after a refresh.

### Fixed
- The last Fire TV fix locked the page at full scale, so a refresh still looked magnified. A narrow Silk window now draws at half size and fills the screen.

## [0.14.3] — 2026-10-27

Closing the player after a long watch no longer freezes the TV.

### Fixed
- After a long movie or live session, closing the player flushed the whole buffer on the TV and the page never came back. That flush is skipped on Fire TV, Samsung, and LG. The home screen returns once the picture is gone.

## [0.14.2] — 2026-10-27

My List is on the TV home, and Fire TV no longer opens the site zoomed in.

### Fixed
- TV home, and the bar on Live, Movies, and Series, now include My List. Those buttons stay on screen when a featured title is showing.
- Fire TV Silk was stretching a phone-sized layout across the TV. The page now lays out at 1080p, and moving with the remote no longer magnifies a tile.

## [0.14.1] — 2026-10-21

Skip intro follows each show's opening, and a video that has started playing is no longer covered by Try again.

### Fixed
- Try again stayed on screen after the picture had already started. Once the video is playing, that screen goes away.
- Skip intro was 1:30 for every series. The player measures the opening and reuses that time for the show. The 1:30 button is only a stand-in until that measurement arrives, and tapping it no longer locks later episodes at 1:30.

## [0.14.0] — 2026-10-13

Episode playback, skip intro, next episode, and the series page now sit on a new version.

### Changed
- The app version is 0.14.0. This collects the improvements shipped through 0.13.100. Fixes after this are 0.14.1, 0.14.2, and so on.

## [0.13.100] — 2026-10-12

Trying an episode again no longer freezes the picture every few seconds while the sound keeps going.

### Fixed
- Try again left a mark on the playlist. The player asked for that playlist every few seconds, and each ask restarted the encode. The picture stopped and the sound ran ahead until the next piece arrived. That restart now happens once.

## [0.13.99] — 2026-10-12

A long live TV session restarts itself when the picture freezes, and sound stays with the picture.

### Fixed
- When a live channel on a TV runs out of video, the player starts that channel again. It used to sit on a frozen picture until you restarted it.
- Picture and sound on a TV stay together through a long live session. A short gap at the end of each piece of video was adding up over hours.

## [0.13.98] — 2026-10-10

Continuing an episode starts where you left off on every device.

### Fixed
- Opening an episode you had already started was still skipping through the picture on a computer until it reached that minute. It now begins at that moment on every device, the same as on a TV.

## [0.13.97] — 2026-10-10

Continuing an episode on a TV starts where you left off.

### Fixed
- Opening an episode you had already started was skipping through the picture until it reached that minute, then playing normally. It now begins at that moment and stays there.
- Live TV: scrolling on a channel row now moves the page, so **Show more categories** under the last row can be reached.

## [0.13.96] — 2026-10-08

Scrubbing an episode responds faster and shows previews further along the bar.

### Fixed
- Encoding now runs at a lower priority than the web server. When several episodes were encoding, the pieces of video you jumped to waited for the processor and took seconds to arrive.
- Pressing skip several times in a row past the prepared part of an episode now asks the server once, for where you stop. Each press used to start its own encode, and they pushed each other out.

### Changed
- Scrub previews now come from the episode file already downloaded to the server, so they appear past the part that has been prepared for playback.

---

## [0.13.95] — 2026-10-08

Episodes that are still being prepared no longer restart their encode every minute or two.

### Fixed
- The server checks the episode's playlist for missing pieces while you watch. It sometimes looked in the middle of a piece being finished, decided one was missing, and restarted the encode. Each restart left a seam where the newest part of the video could stall. It now reads in the safe order and checks twice before restarting.

---

## [0.13.94] — 2026-10-08

The server now records each piece of video an episode asks for.

### Added
- When an episode stops, the server log shows which piece the player asked for, how long it took, and whether the browser gave up on it. That shows where playback broke without needing browser error reports.

---

## [0.13.93] — 2026-10-08

An episode you jumped into partway no longer keeps the server busy after it finishes.

### Fixed
- When you started an episode partway through, the server never treated its encode as finished, so it kept restarting it at the last second. That loop kept taking an encode slot from the episode you were actually watching.

---

## [0.13.92] — 2026-10-08

Episodes no longer freeze about a minute in on a frozen, silent picture.

### Fixed
- Opening an episode sends several requests at once. Each one could start its own download of the episode, and the copies were written into the same file in turns, which scrambled it. Only one download per episode starts now.

## [0.13.91] — 2026-10-08

Starting the next episode no longer stops it a few seconds in.

### Fixed
- Any episode being played stopped the encoding of every other episode on the server, including other people's and your own next episode. The previous episode's player kept doing this after you moved on. An episode now only makes room on the same provider account, and only while it still needs to download.

## [0.13.90] — 2026-10-07

An episode no longer fails with "Invalid data found when processing input".

### Fixed
- Two copies of the episode download could run at once and blank out the start of the saved file, so it could not be opened. Only one download per episode runs now, and a saved file that does not start like a video is downloaded again.

## [0.13.89] — 2026-10-07

The picture no longer freezes for a few seconds while the sound keeps going.

### Fixed
- Each piece of an episode was moved to the start time the playlist expected. The playlist listed every piece as exactly four seconds, but real pieces run anywhere from two to five. After every short piece, the next one was pushed seconds ahead and left a hole the picture stopped on. Pieces now follow straight on from the one before, and the playlist lists their real lengths.
- When your provider answers with an error page instead of the episode, that page is no longer saved as the episode. You see a message and can try again.

## [0.13.88] — 2026-10-07

Episodes play straight through while they are still downloading.

### Fixed
- Encoding used to stop every time it caught up with the download and start again a moment later. Each restart left a break in the picture and sound, and the player paused there. Encoding now waits for the download and runs as one unbroken pass.
- Episodes that were encoded the old way are rebuilt the next time you play them.

## [0.13.87] — 2026-10-07

An episode no longer stops where encoding had to start again.

### Fixed
- A restarted stretch was still stamped at the beginning of the file, so the player closed the video and reported it missing. That stretch is put on the episode clock before it is played, and the opening of the file is left in place.

## [0.13.86] — 2026-10-07

The same moment in an episode no longer closes the video.

### Fixed
- When encoding picked up again partway through, the next piece did not match the opening of the file. The player threw that video away and reported it missing. That piece now uses its own header, so playback continues.

## [0.13.85] — 2026-10-07

An episode no longer dies half an hour in when a piece is slow to arrive.

### Fixed
- A segment that was not ready yet held the connection open until it was cut off, and playback threw the video away. That piece is retried and the episode stays where you were.

## [0.13.84] — 2026-10-07

The picture no longer freezes for a second while the sound keeps going.

### Fixed
- A short gap in the video was leaving the last frame on screen while the audio continued, then the picture jumped ahead. That frame now moves with the sound.

## [0.13.83] — 2026-10-07

Playing an episode no longer deletes the video out from under you.

### Fixed
- A few short pieces in a long episode were treated as a broken file, so playback deleted it while you were watching. That is the missing-file error. Those episodes stay on screen.

## [0.13.81] — 2026-10-07

An episode you already started no longer keeps skipping.

### Fixed
- Opening an episode that was encoded with tiny pieces kept playing that copy. It is encoded again, in steady pieces, the next time you press play.

## [0.13.79] — 2026-10-07

Episodes keep playing instead of jumping and hitching.

### Fixed
- A resumed episode was restarting its clock at zero every few seconds, so the picture jumped. Those pieces stay on the episode clock.
- Scene changes were cutting the video into tiny pieces, so playback hitched every few seconds. Cuts stay about four seconds apart again.

## [0.13.78] — 2026-10-07

Episode progress follows you to other devices.

### Fixed
- Watching part of an episode is saved to your account. Opening that show on another device, or refreshing it, shows the same progress instead of marking the episode unwatched.

## [0.13.77] — 2026-10-07

Scrubbing to a later time actually plays that time.

### Fixed
- Jumping ahead now loads the video at that spot. The seek is not treated as finished just because the clock moved.

## [0.13.76] — 2026-10-06

Search finds the show that’s on, not only the channel name.

### Added
- A search for a game or episode checks the TV guide and lists the channel that’s airing it, including shows that start in the next few hours.

## [0.13.75] — 2026-10-06

Skipping ahead in an episode loads the picture at that spot.

### Fixed
- Pieces made after encoding resumed still started their clock at zero, so jumping ahead found nothing to play. Those pieces are put on the episode clock before playback seeks.

## [0.13.74] — 2026-10-06

Playback no longer freezes where an episode was resumed.

### Fixed
- Resuming an encode was repeating silent picture from that moment on, so the episode froze there every time. That stretch is thrown out and the episode continues with sound.

## [0.13.73] — 2026-10-06

An episode plays again after encoding had to restart.

### Fixed
- The rest of the episode was being hidden once encoding restarted, so pressing play found nothing past that point. Those pieces are back in the playlist, with the restart marked.

## [0.13.72] — 2026-10-06

A restarted encode no longer shows up as a missing file.

### Fixed
- Pieces made after encoding restarted did not match the opening of the episode, so the browser said the file was missing. Those pieces are rebuilt with an opening that stays.

## [0.13.71] — 2026-10-05

Episode playback no longer jumps where an encode was restarted.

### Fixed
- Each time encoding stopped and started again, the next piece began its clock at zero and the picture skipped. Those joins are marked so playback stays on the right moment.

## [0.13.70] — 2026-10-05

Resuming an episode no longer fails as a missing file.

### Fixed
- When encoding picked up in the middle, the next piece did not match the opening of the file. That join is labeled now, and a broken piece is left out instead of failing playback.

## [0.13.69] — 2026-10-05

Pressing play after a pause stays where you left off.

### Fixed
- Coming back to a paused episode was jumping the picture forward over and over. It now continues from the pause.

## [0.13.68] — 2026-10-05

Episodes keep playing through short gaps, and Play next starts the following title.

### Fixed
- A short gap between segments was pausing the picture until you skipped ahead. Playback steps across that gap on its own.
- Play next was still pointed at the episode that just finished, so that episode started over. It now loads the next one.

## [0.13.67] — 2026-10-05

A cut-off episode file no longer ends playback with file not found.

### Fixed
- If the download stops halfway through, playback keeps the part already watched and downloads the episode again instead of asking for a missing segment.

## [0.13.66] — 2026-10-05

Episodes play straight through instead of skipping a second or two.

### Fixed
- Each segment had a short gap at the edge, and the browser jumped it. Episodes are one continuous file again, with a fresh picture at the start of every segment so playback does not freeze or skip.
- An episode already encoded on the server is prepared again the next time you play it.

## [0.13.65] — 2026-10-04

Live channels stay on the current segments when a provider revokes the older ones.

### Fixed
- Some live CDNs reject every segment except the newest few. Playback now keeps that live edge instead of requesting the dead window and filling the error log.

## [0.13.64] — 2026-10-01

Series pages remember your season and can mark a whole season watched.

### Added
- Opening a show lands on the season and episode you were last on, instead of season 1. Mark season watched checks off every episode in that season in one tap.

## [0.13.63] — 2026-09-30

Scrubbing backward in a movie or episode works while it is playing.

### Fixed
- Rewinding only stuck if you paused first. A playing episode treated the rewind as a glitch and jumped back to the old spot. The timestamp now stays where you put it.

## [0.13.62] — 2026-09-30

Movies start encoding as soon as the download has an audio track.

### Fixed
- The audio check was rejecting every file, so playback sat on “first video segment still being prepared” until the entire movie finished downloading. It now sees the audio track and starts.

## [0.13.61] — 2026-09-30

Movies and episodes start again when the opening segment is already encoded.

### Fixed
- Playback was stuck on “first video segment still being prepared” with a 503, even after the video file had been created. A blank playlist no longer blocks a segment that is ready to play.

## [0.13.59] — 2026-09-30

Phones try the raw live stream before re-encoding a channel.

### Fixed
- On a phone, live TV opens the provider’s MPEG-TS stream directly. The server only re-encodes to H.264 and AAC when the phone still cannot decode the channel.

## [0.13.58] — 2026-09-29

Episodes play as video again, with sound, and without the short replay.

### Fixed
- Episodes were advancing as a series of still pictures. They play as normal video again, keep the stereo soundtrack, and no longer replay about a second of picture as they move forward.

---

## [0.13.57] — 2026-09-29

Episode picture no longer repeats itself while the soundtrack plays.

### Fixed
- After sound came back, the picture looped for about a second at a time and then carried on. Playback now stays smooth and keeps the stereo soundtrack.

---

## [0.13.56] — 2026-09-29

Episodes play with sound, including ones opened from a plain link.

### Fixed
- Episodes still played the picture with no sound. Every episode now gets a stereo soundtrack the browser can play, including playlists and plain links.

---

## [0.13.55] — 2026-09-29

Episodes play with sound, including ones that arrive as a playlist.

### Fixed
- Episodes still played the picture with no sound. Playlist episodes and MP4 files now get a stereo soundtrack the browser can play.

---

## [0.13.54] — 2026-09-29

Episodes play with sound, including MP4, and each playlist keeps its own Continue Watching.

### Fixed
- Episodes still played the picture with no sound, including MP4 files. Those files now get a stereo soundtrack the browser can play.
- Switching playlists no longer leaves the previous provider's Continue Watching and My List on screen. Each playlist keeps its own list, including the episode you were on.

---

## [0.13.53] — 2026-09-29

Episodes play with sound in the browser, and Continue Watching can be removed from Live TV, Movies, and Series.

### Fixed
- Episodes played the picture with no sound in the browser, including MP4 files. The soundtrack was in the file; the browser was skipping it.
- Continue Watching on Live TV, Movies, and Series can be removed the same way as on Home.

---

## [0.13.52] — 2026-09-29

Search lists every matching channel, episode rows use the real titles, and North America leaves out Chile and the Dominican Republic.

### Added
- Continue Watching tiles have a remove button, including on Home. Removing a title, or clearing the list, also drops it from the other devices on that account.
- Episode lists show the real episode name, matched by season and episode number, instead of the filename a provider attached.

### Fixed
- The top search bar was returning a single channel for every query.
- North America was still listing Chile and the Dominican Republic, including 24/7 loops whose titles name those places.
- Adult and XXX categories were still showing on Live TV while adult filtering was on.
- An episode could start with the picture moving and no sound, and the tap-for-sound prompt disappeared immediately.
- A live channel could fail to start because a second download was opened while the first was still loading.

---

## [0.13.51] — 2026-09-29

Episode soundtracks that are surround play in the browser.

### Fixed
- Episode files whose real soundtrack is surround (AC-3) were copying a stub AAC track the browser plays as silence. That mix is re-encoded to AAC instead.

---

## [0.13.50] — 2026-09-29

Next episode during the credits advances, and an episode can start while another title is warming.

### Added
- Repeated play/pause taps, seeks that do not land, and reloading the same page are reported so a stuck control can be traced without a support message. Stream addresses and account details are not included.
- The API health watch mail names encode slots that are full, and provider 5xx responses, instead of only listing them as raw counters.

### Fixed
- Play next during the credits stayed on the current episode and rewound it a little. The leftover playhead from the episode being left is ignored until the next title is actually on screen.
- Episodes were stuck on 503 while a next-episode warm held an encode slot. That warm no longer counts as a viewer, so a real play can take the slot. Playback also starts from the first ready segment instead of waiting through a string of 503s.

---

## [0.13.49] — 2026-09-29

Skip intro shows during series openings, and movies in a series can be flipped from the info page or the credits.

### Added
- Skip intro appears in the opening of an episode. Chapter marks are used when the file has them; otherwise a standard opening window is used, and skipping it remembers that timing for the show.
- A movie that belongs to a series lists the prequels and sequels from your library on its info page.
- During the credits, the next movie in that series can start after a short countdown, the same way the next episode does.

---

## [0.13.48] — 2026-09-28

A VOD episode that hits a brief server error keeps playing instead of jumping back to the start.

### Fixed
- When a segment fails to load, playback retries that moment instead of restarting the episode.
- If the playhead still snaps to the opening, it is put back where you were.

---

## [0.13.46] — 2026-09-28

Next episode and skip intro show up during series, timed to the credits and the opening.

### Added
- **Next episode** — the card appears when the credits start, then plays the next episode after a short countdown. Watch credits stays on the ending.
- **Skip intro** — when a file has chapter marks, or after you skip an opening once, later episodes of that show reuse the same timing.
- Intro and credit times are saved per episode, so the buttons do not depend on the last few seconds of a transcode.
- While the next-episode card is up, the following episode starts encoding from the beginning, only after this episode has finished downloading.

---

## [0.13.43] — 2026-09-27

iPhone playback controls stay tappable while a channel is playing, including mute.

### Fixed
- **iPhone player** — buttons receive taps instead of the video layer, so pause, close, and mute work while the stream keeps playing.
- **Mute** — the icon follows the real muted state. A saved volume no longer shows muted while iPhone audio is actually on.

---

## [0.13.42] — 2026-09-26

Marking an episode watched stays on that season, watched episodes follow your account, and a live channel that keeps freezing is restabilized.

### Fixed
- **Series seasons** — checking off an episode in a later season no longer jumps the list back to season 1.
- **Watched episodes** — finished episodes sync with your Streamly account, including titles the provider didn't give a runtime for, and show up on your other devices.
- **Live TV** — a frozen channel is detected on every device, recovered without jumping the live edge, and after two stuck recoveries copied into a short stable window. Desktop demux runs off the main thread. Stalls are reported to Sentry.

---

## [0.13.41] — 2026-09-24

A VOD episode that lost its opening segment now starts over instead of failing to load.

### Fixed
- **VOD load** — if the first few seconds of a cached encode are missing, playback rebuilds that episode from the start. Only one encoder is allowed to write it.

---

## [0.13.40] — 2026-09-24

The remaining small VOD skip was one video frame repeated at every segment edge.

### Fixed
- **VOD hitch** — new encodes are fragmented MP4, which does not overlap the boundary frame. An episode already cached is rebuilt the next time it is played.

---

## [0.13.39] — 2026-09-24

The VOD skip guard now actually runs. The previous one was attached to the wrong player object, so seeking continued.

### Fixed
- **VOD skip** — segment-boundary seeks were still coming from the live gap controller. That controller is now the one that is turned off.

---

## [0.13.38] — 2026-09-24

VOD no longer skips ahead when a segment boundary looks like a gap.

### Fixed
- **VOD skip** — the player was seeking forward over each segment boundary, and undoing that seek made the jump worse. It now leaves the playhead where it is.

---

## [0.13.37] — 2026-09-23

VOD playback no longer jumps ahead a second or two at each segment.

### Fixed
- **VOD skip** — a boundary wait was seeking the playhead forward. Those seeks are cancelled, and the player no longer walks the clock forward on its own.

---

## [0.13.36] — 2026-09-22

Replaying an episode no longer reuses a transcode full of one-frame scraps.

### Fixed
- **Same-episode hitch** — forced keyframes were writing tiny extra segments into the cache. Playing that episode again walked every scrap and paused constantly. Those caches are discarded and encoded again without the extra keyframe cut.
- **In-progress buffer** — the playlist again keeps a few segments ahead of playback, and that lead no longer shrinks as the encode grows.

---

## [0.13.35] — 2026-09-22

VOD episodes keep a buffer instead of pausing at every segment.

### Fixed
- **VOD hitch** — in-progress playlists were hiding more finished segments as the encode grew, so playback sat on the last published segment and paused for a split second each time the next one appeared (about every 5–10 seconds on copied video). Only the newest segment stays hidden.

---

## [0.13.34] — 2026-09-22

VOD downloads can no longer fill the VPS by staying exempt from the cache cap, and capacity samples keep recording when the disk is almost full.

### Fixed
- **VOD source cap** — files touched in the last 3 hours were skipped by the 15 GB sweep, so a busy stretch filled the disk and `GET /api/stream` failed with `ENOSPC` (`Fixes JAVASCRIPT-NEXTJS-1R`). The cap is now hard. Only an in-flight download is kept.
- **Free-space reserve** — source and HLS caches also evict when the volume has under 8 GB free (`STREAM_DISK_FREE_RESERVE_BYTES`), not only when a cache directory is over its own cap.
- **Capacity sampler** — a full disk made the 5-minute cron fail before it could write, so the outage had no samples. The collector frees room in its own samples file and, on the next successful run, moves its cron log onto tmpfs.
- **VOD hitch** — episodes no longer pause for a split second every few seconds. The player was seeking at each segment boundary; it now stretches the short video tail and only skips a hole when playback is actually stuck.

---

## [0.13.33] — 2026-09-19

TV live recovers a frozen fullscreen stream the same way flipping the channel does.

### Fixed
- **TV fullscreen live** — quality is no longer recapped to the bigger surface, which wedged Samsung/webOS after leaving the modal player.
- **TV fullscreen resume** — if the TV pauses MSE on enter/exit fullscreen, playback restarts at the current position.
- **TV freeze rebuild** — if play / media recover / reload still leave a stuck playhead, the player tears down and rebuilds the pipeline (what flipping away and back already did). Cap of two auto-rebuilds per freeze streak.

---

## [0.13.32] — 2026-09-19

Live TV search puts the event you’re looking for above generic network channels.

### Fixed
- **Live search ranking** — “ufc” no longer buries the fight under UFC Network. Numbered events (UFC 311) and channels actually playing that title rank first; generic network-name hits come after.

---

## [0.13.31] — 2026-09-15

Mark as watched actually marks the episode, and transcode mkdir retries after a full disk.

### Fixed
- **Mark as watched** — the saved 92% bookmark now counts as completed. `Math.floor(duration × 0.92)` was 1 second below the completion check for most real episode lengths, so the toggle appeared to do nothing.
- **Watched circle** — tapping the episode circle fills it immediately. Rows without Xtream runtime can still be marked watched.
- **Episode runtime** — Xtream `duration_secs` sent as a string is parsed, so more rows get a mark-watched control.
- **Transcode disk** — `mkdir` on a full disk sweeps old HLS cache and retries once (`Fixes JAVASCRIPT-NEXTJS-1K`).

---

## [0.13.30] — 2026-09-13

Stop the VPS disk from filling with old HLS transcodes, and stop capacity mail from staying red after a prune.

### Fixed
- **Transcode disk cap** — HLS segment cache is LRU-evicted with `STREAM_TRANSCODE_MAX_BYTES` (default 20 GB). Idle stop was keeping every title on disk, which filled the VPS.
- **Capacity alerts** — disk signal uses the latest sample, so a cache prune does not keep emailing `upgrade_now` for 48 hours.

---

## [0.13.29] — 2026-09-09

VOD transcode no longer paints a grey, color-smeared picture, and keeps encoding if you pause.

### Fixed
- **Scale** — `STREAM_TRANSCODE_MAX_HEIGHT` is applied as height (1080p → ~960×528), 16-aligned for hardware decoders. It was wrongly used as width (540×304).
- **Profile** — ultrafast x264 now forces Main (`cabac=1`) instead of Constrained Baseline.
- **Startup** — ffmpeg waits for 48MB of the source (10-bit HEVC) so the first segments are not black/corrupt.
- **Pause** — incomplete encodes keep running after pause/close; idle slots are only reclaimed when a new title needs ffmpeg.

---

## [0.13.28] — 2026-09-09

Live TV Auto quality is no longer stuck on the lowest rung, and movies can load panel sidecar subtitles.

### Changed
- **Live quality** — Chrome/Brave Auto uses the highest remaining H.264/AAC rung (HEVC/Dolby still skipped). Desktop live is not capped to the player window size.
- **Subtitles** — HLS WebVTT, CEA-708, and Xtream sidecar SRT/VTT show in the captions menu when the provider includes them. Live DVB/teletext is still not decoded in-browser.

---

## [0.13.27] — 2026-09-09

Episode VODs stutter less — playback stays behind the transcode instead of freezing every few seconds.

### Fixed
- **VOD transcode startup** — Do not start the player on a single 2s fragment at the encode tip; wait for a few published segments and hide the tip as soon as disk is ahead.
- **Segment length** — Default `STREAM_TRANSCODE_HLS_TIME` is 4s (was 2s), matching the holdback cushion.
- **Source cache** — Default `STREAM_VOD_SOURCE_START_BYTES` is 24MB so ffmpeg has more of the file before playback.

---

## [0.13.26] — 2026-09-09

Mark episodes as watched from the series page and keep finished episodes tracked.

### Added
- **Mark as watched** — Circle/check button on each episode row; tap to toggle watched or unwatched.

### Fixed
- **Completion tracking** — Finishing an episode (or scrubbing past ~92%) now saves a completion bookmark instead of clearing resume, so “Watched” badges stick.
- **Persist consistency** — Resume, scrub, close, wake, and ended events all use the same persist decision path.

---

## [0.13.25] — 2026-09-09

Jumping ahead in a transcoded episode no longer freezes on a Cloudflare 524.

### Fixed
- **Seek freeze / 524** — Restarting an MKV encode at a later time (e.g. 48:34) held `/api/stream` for up to 120s. Cloudflare cut it off and the player had already torn down. The origin now returns 503 quickly, the current picture stays up until the new playlist exists, and 524 is treated as still-preparing.

---

## [0.13.24] — 2026-09-09

Clicking the VOD seek bar on transcoded episodes (MKV series) now jumps to that time.

### Fixed
- **Seek bar click still did nothing** — ±10s already used `<video>.duration` and Xtream runtime; the bar did not, so it stayed disabled on transcoded series (e.g. Sopranos). Clicks are handled on the track, not a disabled range input.

---

## [0.13.23] — 2026-09-09

Seek jumps work again — fragment loads no longer crash reading playlist text.

### Fixed
- **Seek bar click did nothing** — Duration parsing read `XMLHttpRequest.responseText` on every `/api/stream` load, including `.ts` fragments (`responseType: arraybuffer`). That threw `InvalidStateError` and aborted the jump. ±10s still worked from already-buffered media.

---

## [0.13.22] — 2026-09-08

Clicking the VOD seek bar jumps to that time instead of restarting the title.

### Fixed
- **Seek click restarted from 00:00** — A mid-bar click used the range input’s stale playhead (usually the start) and rebuilt transcoded titles from the beginning. Clicks now use the pointer position on the track.
- **Empty-bar seek** — Seeks wait until title duration is known so they cannot map to 0:00.

---

## [0.13.21] — 2026-09-08

The VOD seek bar stays visible even when title duration is still probing.

### Fixed
- **Seek bar missing after last update** — Movies and episodes always show the bar. A late or missing duration probe no longer unmounts it.
- **Transcode duration** — Playlists now include `#EXT-X-STREAMLY-DURATION-SEC`; the player reads the tag if the duration header never arrives.
- **Seek bar hard to see** — Track contrast is higher and the thumb stays visible on phones and TVs (no hover-only fade).

---

## [0.13.20] — 2026-09-07

Desktop playback keeps going when you leave the tab, and GitHub plus Ko-fi are visible in the app chrome.

### Changed
- **Player keeps playing on desktop tab hide** — YouTube/Netflix-style background audio. Living-room TVs still suspend after 5s. Picture-in-Picture is never paused.
- **Home page GitHub link** — header and footer now sit GitHub next to Discord (repo, not only Discussions feedback).
- **Sidebar Support** — Ko-fi tip link (`ko-fi.com/freeforall`) in the logged-in left menu and mobile More sheet.

---

## [0.13.19] — 2026-09-06

TV-safe share links play without login, and production Sentry errors from stream/xtream/img are fixed.

### Fixed
- **TV-safe URL in a browser** — opening `/api/stream` in a new tab or incognito now redirects to a standalone `/play` page (hls.js) instead of dumping the raw playlist.
- **VLC / Infuse 403** — the stream proxy now allows well-known media-player user agents, not only `Mozilla/…` browsers.
- **Provider URL** — copy uses the real upstream from the proxy (`direct_source` included) instead of a reconstructed Xtream path.
- **Sentry `ResponseAborted` / failed-to-pipe** — treat client disconnects on `/api/stream` and `/api/img` as normal close, not crashes (`JAVASCRIPT-NEXTJS-17`, `JAVASCRIPT-NEXTJS-1H`).
- **Sentry `Invalid string length`** — do not rewrite huge HLS playlists in memory (`JAVASCRIPT-NEXTJS-1F`).
- **Sentry `Invalid URL` on `/api/xtream`** — reject unparseable panel URLs with HTTP 400 instead of throwing (`JAVASCRIPT-NEXTJS-W`).
- **Sentry Safari `NotFoundError` on `/login`** — drop WebKit “object can not be found here” removeChild races (`JAVASCRIPT-NEXTJS-1G`).
- **TV-safe redirect origin** — `/api/stream` browser navigation uses a relative `/play` Location so production is not rewritten to localhost.

### Changed
- Share menu opens the TV-safe stream in a new tab. Raw provider URLs are copied, because panels reject Chrome.

---

## [0.13.18] — 2026-08-22

Stop Live TV from hanging in a React update loop, and stop /api/stream from crashing on HTTP 304.

### Fixed
- **Live TV render loop** — idle programme-search used a fresh `[]` every render (`Maximum update depth exceeded`).
- **Stream proxy 304** — `/api/stream` no longer forwards `If-None-Match` / `If-Modified-Since`; 304 cannot be a Fetch Response.
- **Prefs hydrate** — guard a missing zustand persist API (`hasHydrated`).

### Changed
- Sentry drops RSC client-manifest mismatches after rolling deploys, browser-extension `removeChild` races, and Safari `Load failed`.

---

## [0.13.17] — 2026-08-16

Stop Samsung / TV live from skipping: no live-edge catch-up seeks or hole nudges.

### Fixed
- **TV live skip** — hls.js was seeking forward when the TV fell behind (`liveMaxLatencyDurationCount: 14`) and nudging `currentTime` over playlist holes. TV live now never catch-up seeks and never hole-nudges.
- **TV live recovery** — stalls, video errors, and audio-append hiccups no longer call `recoverMediaError` / `startLoad(-1)`.
- **Live network retry** — `startLoad()` at the current position instead of the playlist edge.

---

## [0.13.16] — 2026-08-16

Stop live TV from repeating on Samsung and other smart TVs.

### Fixed
- **TV live repeat** — removed the auto freeze watchdog. `recoverMediaError` and `startLoad` were replaying the sliding window.
- **TV live wake** — after standby, only resume loading at the current position. No `startLoad(-1)` or media-recover.

---

## [0.13.15] — 2026-08-15

Stop Samsung / TV live from repeating and jumping after the freeze-recovery change.

### Fixed
- **TV live jump/repeat** — automatic `startLoad(-1)` and pipeline rebuilds were snapping the live edge. Recovery now only `play()` / media-recover / `startLoad()` after a long true freeze.
- **TV live HLS** — restored the calmer pre-0.13.14 sync (no buffered-edge mode, no 1s+ hole skips).

---

## [0.13.14] — 2026-08-15

Keep live events playing on Samsung and other smart TVs without flipping channels.

### Fixed
- **TV live freeze** — Tizen/webOS/Silk decoder stalls stop `timeupdate`, so the old 32s stuck check never ran. A 1s poll now recovers automatically: gentle media recover, then live reload, then a full rebuild (same as flipping the channel).
- **TV live events** — stay further behind the unstable edge, tolerate playlist holes, and keep MSE memory modest so the picture is less likely to freeze mid-event.

---

## [0.13.13] — 2026-08-14

Stop live TV skip/stall from Chromecast pre-warm hammering `/api/cast/resolve`.

### Fixed
- **Live Cast pre-warm** — no longer rebuilds on every `timeupdate` or retries resolve in a loop on 422; live background prep only runs when Cast UI is open or already casting, with a failure cooldown so parallel `cast=1` fetches stop fighting provider connection limits.

---

## [0.13.12] — 2026-08-10

Brazil-friendly Portuguese defaults, stronger IPTV Web Player SEO, and new guides.

### Added
- **Guides** — [Best IPTV Web Player for Xtream Codes in 2026](https://iptvwebplayer.org/blog/best-iptv-web-player-xtream-codes-2026), [How to Use an IPTV Web Player (No App Needed)](https://iptvwebplayer.org/blog/how-to-use-iptv-web-player), and pt-BR [Como usar o Streamly](https://iptvwebplayer.org/blog/como-usar-streamly-xtream-m3u).
- **VOD language** — Brazilian panel tags (`BR`, `BRASIL`, …) map to Portuguese; filter label **Português**.

### Changed
- **Geo defaults** — Brazil IP / Brazilian timezones default Movies/Series to `PT` instead of LatAm Spanish.
- **Landing SEO** — title, H1, and hero lead: “Streamly — Modern IPTV Web Player for Xtream Codes.”

---

## [0.13.11] — 2026-08-10

VOD fallback when the browser can't decode AC-3/DTS audio.

### Fixed
- **VOD AC-3/DTS audio** — when the browser can't decode a single unsupported audio track (or plays video with silence), request server HLS transcode (`copyVideo` → AAC) instead of giving up after `swapAudioCodec()`.

---

## [0.13.10] — 2026-08-07

Category visibility settings and Docker SQLite bootstrap fix.

### Added
- **Category visibility** — Settings → choose which Live / Movies / Series categories appear in pickers (per Xtream login).

### Fixed
- **Docker / fresh SQLite** — startup now creates core tables (`users`, `auth_tokens`, provider accounts, etc.) so account signup works without a manual `npm run db:push`.

---

## [0.13.8] — 2026-07-24

Download VOD episodes to disk before transcoding so playback no longer stalls or loops mid-episode.

### Fixed
- **VOD mid-episode pause/loop** — download the source file locally first, then run ffmpeg from disk so a dropped provider connection cannot freeze or loop the playlist.
- **False episode complete** — early `#EXT-X-ENDLIST` is ignored until ~92% of known duration (or a full source download) is encoded.
- **Series finale loop** — re-wire transcode end detection so autoplay advances instead of hls.js live-sync snapping back.
- **Stream ENOENT** — missing `index.m3u8` returns soft 503 and restarts the job instead of throwing.

### Added
- **VOD source cache** — `STREAM_VOD_SOURCE_DIR` / `STREAM_VOD_SOURCE_START_BYTES` (disable with `STREAM_VOD_SOURCE_CACHE=0`).

---

## [0.13.7] — 2026-07-18

Brave cast guidance, Continue Watching sync via PIN, and one clear search bar.

### Fixed
- **Cast (Brave → Samsung)** — Media Router / Shields recovery tips; Chromecast built-in required (not Smart View).
- **Continue Watching** — PIN pairing carries Streamly session so progress syncs phone → TV; faster TV pull and server-side merge.
- **Search** — single TopBar field on Live/Movies/Series; min length 2 everywhere; retry when search APIs fail.

---

## [0.13.6] — 2026-07-18

Quieter API health alerts and steadier VOD resume after background.

### Fixed
- **Monitor** — stop duplicate API health alert emails.
- **Player** — resume VOD after background at the saved position.

---

## [0.13.5] — 2026-07-16

Resume VOD after a break at the right time — not 00:00.

### Fixed
- **Pause → break → play at 00:00** — wake full-reinit now restores absolute position / `tc_seek` instead of cold-starting the episode.
- **Duplicate ffmpeg** — serialize per-job spawn so concurrent resume paths cannot orphan multiple encodes on one cache dir.

---

## [0.13.4] — 2026-07-16

Stop mid-episode Unable to play when the VPS is briefly overloaded.

### Fixed
- **VOD hard-fail mid-play** — soft-retry 502 while an episode is already playing; resume failed ffmpeg jobs from flushed segments; lighter `ultrafast` x264 default.

---

## [0.13.3] — 2026-07-16

Stop VOD transcode playback from skipping a second when encode lags.

### Fixed
- **VOD skip/stutter** — in-progress HLS playlists hold back the freshest segments; player retries 503 prep instead of jumping ~1s buffer holes; hls.js stays further behind the encode edge.

---

## [0.13.2] — 2026-07-12

Live Trending on TV loads much faster from cache.

### Fixed
- **Trending on TV speed** — warm assembled shelf is served even when the browser sends EPG hints; React Query no longer refetches as IndexedDB fills; cold hint wait cut from 2.5s to 400ms (skipped when local titles are warm).

---

## [0.13.1] — 2026-07-11

Fix Live TV black screen on smart TVs after opening a channel.

### Fixed
- **TV live black screen** — brief visibility/pagehide flickers on Silk/Tizen/webOS no longer pause HLS without resume; wake always restarts `startLoad()`.

---

## [0.13.0] — 2026-07-11

Favorite channels from the All Channels category popout.

### Added
- **Category overlay My List** — heart toggle on each channel row when you open a category from All Channels (“See all”), synced with My List prefs and cloud favorites.

---

## [0.12.1] — 2026-07-10

Fix Chromecast title-only stall; add cast monitoring.

### Fixed
- **Cast HEVC reuse** — stop sending the browser’s active HLS level (often HEVC/Dolby); always resolve a cast-safe rung from the master.
- **Cast live segment UA** — keep `type=hls` on cast live segments so upstream uses Smarters UA (VLC UA was 403ing many CDNs).
- **Cast stall detection** — if the TV never reaches PLAYING within ~18s, show an actionable error instead of silent title+icon.

### Added
- **Cast metrics** — funnel counters in `/api/metrics` (`cast.prep_*`, `cast_stall`, `cast_stream_4xx`, …).
- **`/api/cast/events`** — client reports prep/load/playing/stall for the funnel.
- **`/api/cast/diag`** — token-gated probe (browser vs Chromecast UA + first segment) for support debugging.

---

## [0.12.0] — 2026-07-09

Cast to TV starts faster and more reliably; iPhone gets real AirPlay.

### Added
- **Cast pre-warm** — resolve and warm Chromecast-safe HLS while watching so Cast to TV is near-instant.
- **`/api/cast/resolve`** — server picks a single playable media playlist for live cast.
- **Persistent Cast button** — Cast in the main player chrome; connected sessions follow channel changes.
- **iOS AirPlay** — AirPlay picker from the player; Share prioritizes AirPlay and a TV-safe proxied URL.

### Fixed
- **Title + cast icon, no video** — stop sending master playlists / raw MKV to the default Chromecast receiver.
- **TV-safe copy URL** — Share copies same-origin `/api/stream?cast=1` instead of the raw provider URL.

---

## [0.11.14] — 2026-07-07

Mobile live TV recovers when audio plays but the picture stays frozen.

### Fixed
- **Mobile live audio-only** — auto-reload on a safer HLS quality rung when video dimensions stay zero; Try again on the banner.
- **Native iOS frozen frame** — reload the stream when playback time stops advancing (without buffer-low seeks that caused jumps).
- **Phone live quality lock** — start on the lowest browser-safe rung so ABR cannot drift into HEVC/Dolby mid-playback.

### Changed
- **www redirect** — Caddy redirects `www` to apex domain.

---

## [0.11.12] — 2026-07-04

Mobile and desktop get stronger background recovery after tab sleep or bfcache restore.

### Fixed
- **pagehide / pageshow** — recover after mobile Safari bfcache and tab restore, not only `visibilitychange`.
- **freeze / resume** — suspend and recover on Android Chrome page lifecycle events.
- **iOS long background** — full pipeline reinit after 60s+ hidden instead of only calling `play()` on a stale native HLS session.

---

## [0.11.11] — 2026-07-04

TV browsers no longer freeze after overnight standby when leaving the player.

### Fixed
- **TV overnight freeze** — suspend HLS on TV/tab sleep (`pause` + `stopLoad`) instead of leaving a stale MSE session running overnight.
- **Wake recovery** — soft HLS reload on resume; removed `video.load()` wake path that froze Samsung/Fire TV browsers after standby.
- **Player close** — defer `hls.destroy` on close so browse UI remount does not race teardown and lock the whole browser tab.

---

## [0.11.9] — 2026-07-01

Pause is respected during MKV transcode; no more random resume or skip.

### Fixed
- **Pause** — transcode fragment loads no longer call `video.play()` on every segment (fixes unprompted resume and timeline jumps while paused).
- **Edge watcher removed** — the transcode buffer interval no longer runs `hls.startLoad` or dispatches fake `ended` events mid-episode.
- **Autoplay** — next-episode advance ignores synthetic `ended` while paused and skips countdown when the user has paused.

---

## [0.11.7] — 2026-07-01

Stabilize series transcode playback and stop false autoplay skips.

### Fixed
- **Transcode ended detection** — HLS snap-backs and encode stalls no longer dispatch `ended` mid-episode; autoplay only runs at the real finale or on native `ended`.
- **Player startup** — episode transcode URL is set once per episode in layout; prep UI no longer resets when transcode flags flip mid-playback.
- **Series warm / autoplay** — disabled neighbor transcode warming and removed transcode-buffer polling that advanced episodes early.

---

## [0.11.5] — 2026-07-01

Series playback no longer auto-advances when transcode encode stalls mid-episode.

### Fixed
- **False episode end** — reaching the live transcode buffer edge no longer fires `ended` unless the playhead is actually near the episode finale (fixes frequent auto-skip to the next episode).
- **Series warm** — only the immediate next episode is warmed, after a delay; prev-episode and wrap-around warm removed to avoid single-connection panel contention.
- **Resume bootstrap** — timeline hold is applied atomically on episode change so continue-watching is not cleared before the pipeline starts.

---

## [0.11.3] — 2026-07-01

Series episodes no longer restart or skip on first play.

### Fixed
- **Series binge warm** — neighboring episodes are no longer fetched as raw MKV (which tripped single-connection panels and caused opening-credit flashes).
- **Resume + transcode** — continue-watching position is applied on the first transcode request (`tc_seek`) instead of starting at 0s and seeking after decode begins.
- **Player startup** — transcode URL is set before the playback pipeline attaches, avoiding a one-time restart at the beginning of each episode.

---

## [0.11.2] — 2026-07-01

VOD probing no longer exhausts single-connection IPTV panels.

### Fixed
- **VOD format probe** — only checks MP4 once (not MP4/M4V/MOV/TS); stops on provider busy (502/551) instead of burning four slots.
- **VOD fallback** — brief cooldown before opening the declared MKV stream so single-connection panels can release.
- **MKV + transcode** — skips pre-play extension probes when server transcode is enabled.
- **Series detail** — removed automatic transcode warm on page load that opened a provider connection before Play.

---

## [0.11.1] — 2026-07-01

Live TV search finds channels across the full catalog.

### Fixed
- **Live TV search** — server-side name search scans the full channel list instead of a 240-row sample; programme (EPG) title search is on by default.
- **Live shelf search playback** — channels from search results play without requiring a shelf row context.

---

## [0.11.0] — 2026-07-01

Discovery shelf filters, smarter For You rows, and gentler VOD format probing.

### Added
- **VOD format probe (`probe=1`)** — sequential MP4/M4V/MOV/TS checks with a 700ms gap and 16-byte upstream sniff so single-connection panels are not exhausted before MKV transcode.

### Fixed
- **Movies/Series discovery shelves** — shelves stay visible when category, language, or search filters are active; only non-matching titles are removed.
- **For you vs Continue Watching** — For You suggests unwatched titles by genre taste; excludes continue-watching recents.
- **VOD playback on strict panels** — format probing no longer hammers the provider with parallel extension requests before MKV fallback.

---

## [0.10.5] — 2026-06-27

Probe for MP4 and other browser-friendly VOD formats before defaulting to MKV.

### Added
- **VOD format probe** — when panel metadata says MKV (or another risky container), try MP4/M4V/MOV/TS via a lightweight `/api/stream` check before playback; use `direct_source` when the panel provides one.

---

## [0.10.4] — 2026-06-27

Sanitize player error messages when providers return HTML.

### Fixed
- **Player errors** — no more raw HTML/Cloudflare pages in the "Unable to play" overlay; show plain-language fallbacks instead.

---

## [0.10.3] — 2026-06-27

Player close freeze fix for mobile and desktop browsers.

### Fixed
- **Player close** — defer HLS teardown on every client (not only TV/Silk); mobile phones and desktop Chrome get the same non-blocking close path as living-room TVs.

---

## [0.10.2] — 2026-06-27

Fix TV player close freezing the app.

### Fixed
- **Player close on TV** — defer browse remount and HLS teardown so the overlay dismisses before heavy work; guard double-close and history cleanup races.
- **TV close control** — floating X stays pointer-reachable; Backspace closes like other remotes.

---

## [0.10.1] — 2026-06-27

Faster TV navigation between hub and Live/VOD/Series pages.

### Changed
- **TV hub prefetch** — warm route chunks and slim catalogs while on the home menu; tiles prefetch on D-pad focus.
- **Shorter TV deferrals** — catalog fetch, discovery shelves, live browse UI, and shelf loading start sooner on living-room TVs.
- **Back to Home** — TV sub-nav prefetches the hub route on focus.

---

## [0.10.0] — 2026-06-27

TV Live browse defaults and tighter North America region filtering.

### Changed
- **TV Live** opens into category shelves by default; Guide/List toggle removed on living-room TVs.
- **Live TV search** — keyboard no longer dismisses after one letter; category lists scroll while filtering.
- **North America filter** — Arabic, Latin American, and other foreign shelves hidden unless that region is selected.
- **Live catalog API** — no unfiltered channel fallback when regional sampling returns empty.

---

## [0.9.0] — 2026-06-26

VPS capacity monitoring — know when to upgrade your server.

### Added
- **Host metrics collector** — cron-friendly script samples RAM, CPU, disk, and egress every 5 minutes.
- **`GET /api/metrics`** — protected endpoint for Node memory, concurrent proxy streams, and upgrade signals.
- **`npm run monitor:report`** — capacity report with `ok` → `watch` → `upgrade_soon` → `upgrade_now` findings.
- **`scripts/vps-monitoring-setup.sh`** — one-time VPS installer (secret, `vps-spec.json`, cron, logrotate).

---

## [0.8.2] — 2026-06-26

TV Live UI overhaul — readable 10-foot text, fixed category picker freeze.

### Fixed
- **Categories freeze on TV** — full-screen paginated category grid replaces the heavy modal/virtualizer that locked the page.
- **Tiny text on Samsung / TV browsers** — living-room font scale no longer shrinks to 80% at 100% browser zoom.
- **TV Guide readability** — taller rows, wider channel column, larger programme text and controls.

### Changed
- **TV Live toolbar** — larger Categories, Browse, and TV Guide buttons; Continue Watching hidden on guide view.
- **Category pick** on TV opens channel list overlay (same as shelf “See all”) instead of filtering into the desktop grid.

---

## [0.8.1] — 2026-06-26

Live TV layout fills wide screens — no more empty shelf gaps on TV.

### Fixed
- **Live TV blank space** — "+N more" sits inline after channel cards instead of on the far edge; shelves show up to 10 channels per row on TV.
- **TV channel card sizing** — responsive widths scale with viewport so rows use the full screen.
- **TV Guide height** — programme grid uses more vertical space on living-room TVs.

### Changed
- **TV Live page** — tighter padding and compact header so browse/guide content gets more room.

---

## [0.8.0] — 2026-06-26

TV discovery browse, cable-style live guide, and Balkan region filtering.

### Added
- **TV Movies/Series discovery** — horizontal shelves (Continue Watching, For You, Trending, Top Rated, Newly Added) on the landing view before category pick.
- **TV Live TV guide** — Browse / TV Guide toggle with horizontal category shelves (now-playing subtitles) and a cable-style programme grid with EPG on living-room TVs.
- **Browse by category** section below discovery rows on TV VOD pages.

### Fixed
- **TV blank space** — movie/series grids and settings tiles use full screen width on large TVs.
- **Wrong region channels** — Balkan IPTV prefixes (`|BLN|`, `|HRV|`, `|MKD|`) and country names (Bosnia, Croatia, etc.) map to Europe and hide from North America.

### Changed
- **TV hub** — Movies and Series subtitles now say “Discover & browse”.
- **TV settings** — four-column tile layout on wide screens.

---

## [0.6.0] — 2026-06-25

Chromecast live playback and TV-simple UI.

### Added
- **TV simple hub** — four large tiles (Live TV, TV Series, Movies, Settings) with no catalog work on home.
- **TV lightweight browse** — category-first live, movies, and series; no discovery shelves or EPG scans on TV.
- **Saved playlist edit (web)** — inline form to update server, username, password, and name on Settings → Saved playlists.

### Fixed
- **TV “Application error” on join** — align server and client TV detection via middleware hints so login PIN tab and living-room shell hydrate without mismatch.
- **TV Live TV crash** — always mount live search context on `/app/live` (required by the live page shell).
- **Mobile freezes** — stop auto-loading heavy home recommendation shelves on phone/tablet; defer live catalog prefetch, cloud sync, geo detect, HLS preload, and shelf EPG scans.
- **TV browse clutter** — region filter with geo default, paginated categories, and a compact channel list instead of a dense grid.
- **Saved playlists on TV** — restore encrypted playlists when Streamly signs in after cached creds; preload playlist list in settings.
- **Chromecast live stuck on cast icon** — only send media playlists (not master manifests) to the TV; reuse the browser’s active HLS level URL when casting.
- **Cast segment fetching** — segment URLs in cast manifests now use the VOD proxy path for `.ts`/`.m4s` so Chromecast gets proper range responses.
- **Cast prep false positives** — readiness checks require actual segment references, not master-only playlists.
- **TV browser crashes on open** — skip marketing landing on TV UA; disable auto-rich home, catalog prefetch, and perf HUD on living-room clients.

### Changed
- **TV navigation** — hub has no top nav; sub-pages use Home back + Settings only.
- **TV settings** — tile menu with Playlists (switch/add/rename/remove), Account, Parental, Sign out.
- **TV focus** — stronger D-pad highlight ring and auto-focus first button on each screen.

## [0.5.0] — 2026-06-25

Mobile playlist menu, episode flip, Chromecast live, and TV chrome fixes.

### Fixed
- **Playlist restore race** — poll NextAuth before activating saved providers; retry once on failure and surface errors on onboarding.
- **Next-episode freeze/loop** — clear stale transcode timeline state when the episode identity changes.
- **Mobile playlist menu cut off** — scrollable dropdown, left-aligned on phones, pinned Manage footer.
- **Chromecast live black screen** — resolve nested HLS masters to a cast-safe variant and always tag URLs with `cast=1`.

### Changed
- **TV layout** — Discord community strip and nav link removed from TV chrome; playlist switcher visible from small breakpoints.

## [0.4.2] — 2026-06-22

Saved playlists restore reliably when signing in on a new device.

### Fixed
- **Missing playlists on new devices** — session bootstrap now waits for Streamly sign-in before loading encrypted provider accounts instead of giving up on first paint.
- **Cookie-only sessions not synced** — IPTV credentials stored only on one device are auto-saved to your Streamly account when you sign in there.

### Added
- **Saved playlist picker on onboarding** — choose from your cloud-saved playlists without re-entering Xtream credentials when auto-restore cannot reach the provider.

## [0.4.1] — 2026-06-22

Fix series episodes looping at the end of transcoded (MKV) playback.

### Fixed
- **Series replay loop at episode end** — stop hls.js after finale, detect encode-edge stall and backward snap-back, and advance autoplay even when duration metadata is missing.
- **Next-episode resume** — reset resume lock when switching episodes so binge playback starts cleanly.

## [0.4.0] — 2026-06-22

Regional filtering, VOD browse improvements, and IP-based defaults.

### Fixed
- **North America region filter leaked foreign channels** — `|EU|`, `|ALB|`, and other IPTV regional prefixes are now recognized; category drill-down and see-all overlays respect the active region.
- **Movies/Series English filter hid discovery shelves** — genre rows and trending rails stay visible when a language filter is active.

### Added
- **Release date sort** for Movies and Series.
- **IP-based defaults** — Live TV region and VOD language default from geolocation (timezone fallback).

## [0.3.0] — 2026-06-19

Production bundle: Smart TV onboarding, GitHub Discussions community links, and Continue Watching reliability.

### Added
- **Smart TV setup page** (`/tv`) — QR code, PIN pairing, per-platform guides.
- **GitHub Discussions** — Feedback & Ideas thread; links in footer, Settings, README.
- **TV app store scaffolds** — `tv-apps/` wrappers for Samsung, LG, and Fire TV.
- **Persistent TV PIN pairing** — codes stored in SQLite.

### Fixed
- **Live TV Continue Watching sometimes did nothing** — play from saved recents when catalog lookup fails.
- **Movies Continue Watching** — resume from recent metadata when catalog enrichment misses.

### Changed
- **Native TV browsers** — reduced motion for snappier channel zapping.

## [0.2.40] — 2026-06-19

### Added
- **GitHub Discussions** — enabled on the repo with a **Feedback & Ideas** thread for feature thoughts (no issue required).
- **Community links** — footer, Settings, blog shell, and README point to Discussions alongside Discord.

### Changed
- Changelog page cross-links **CHANGELOG.md** on GitHub and **GitHub Discussions** for feedback.

## [0.2.39] — 2026-06-19

### Added
- **Smart TV setup page** (`/tv`) — QR code, PIN pairing steps, and per-platform guides (Samsung, LG, Fire TV, Android TV).
- **TV app store scaffolds** — `tv-apps/` wrappers for Samsung Tizen, LG webOS, and Fire TV submission.
- **Persistent TV PIN pairing** — codes stored in SQLite so linking survives restarts and multi-process deploys.

### Fixed
- **Live TV Continue Watching sometimes did nothing** — play from saved recents when catalog lookup fails; touch-friendly Watch overlay on media cards.
- **Movies Continue Watching** — resume playback from recent metadata when catalog enrichment misses.

### Changed
- **Native TV browsers** — reduced motion for snappier channel zapping on Tizen, webOS, and Silk.

## [0.2.37] — 2026-06-17

### Fixed
- **Series playback jumping backward and looping** — growing transcode HLS manifests re-fired `MANIFEST_PARSED` and reset playhead to 0; now only bootstraps once; edge nudges preserve current time.
- **Slow episode start** — non-blocking transcode warm, single ffprobe, 2s segments, pre-warm resume/next episode, MP4 HEAD probe, cached `get_series_info`.

### Changed
- **Transcode edge watchdog** — nudge only when buffer is nearly dry (≤3s ahead), debounced to avoid seek storms.

## [0.2.35] — 2026-06-17

### Fixed
- **Sentry noise from browser userscripts** — drop extension/userscript errors (`app://`, `*.user.js`) in client `beforeSend` so third-party scripts on `/login` do not create production alerts.

### Changed
- **Sentry automation prompt** — committed to repo; noise issues are auto-ignored with a comment instead of leaving alerts open.

## [0.2.32] — 2026-06-14

### Fixed
- **Mobile player controls blocked by bottom nav** — hide the tab bar while playback is open; raise player z-index above chrome; safe-area padding on control bar.
- **Cannot reopen player after close (continue watching)** — fix browse UI stuck empty after rapid close/reopen; skip stale `history.back()` when user already started playback again.

## [0.2.31] — 2026-06-14

### Fixed
- **Page unresponsive after Discord dismiss (scroll only)** — remove `touchend` preventDefault that poisoned taps on iOS; drop `content-visibility` on live shelves (broken hit targets after layout shift); hide Discord strip on mobile; defer shelf EPG on phones; close ghost-opened category overlays on dismiss.

## [0.2.30] — 2026-06-14

### Fixed
- **Discord banner dismiss freezes mobile** — defer `localStorage` write; collapse animation instead of instant unmount; block iOS ghost-tap bleed-through; debounce live shelf auto-load after layout shifts.

## [0.2.29] — 2026-06-14

### Fixed
- **Mobile navigation feels frozen between pages** — bottom nav uses non-blocking transitions; live shelf bootstrap fetches one batch then yields; catalog prefetch deferred on phones; live search context scoped to main content only.

## [0.2.28] — 2026-06-14

### Fixed
- **Mobile bottom navigation not clickable** — nav portals to `document.body` with a higher z-index; cookie banner and version badge sit above the bar instead of covering it; touch-friendly tap targets on iOS/Android.

## [0.2.27] — 2026-06-14

### Fixed
- **Live TV shelf 502 (Sentry `/app/live`)** — serve stale disk catalog before blocking on upstream; shelf APIs return a degraded empty payload instead of HTTP 502; client never throws unhandled rejections on load-more or prefetch.

## [0.2.26] — 2026-06-14

### Added
- **Discord visibility in the app** — sidebar link, mobile More menu, TV top nav, and a dismissible community strip on logged-in pages (in addition to Settings).

### Fixed
- **Live TV shelf 502 errors** — stale disk catalog fallback when upstream refresh fails; client retries and in-page “Try again” instead of unhandled rejections (Sentry `/app/live`).

## [0.2.25] — 2026-06-13

### Fixed
- **Chrome clicks blocked while scrolling** — stop EPG cache readiness from scanning thousands of IndexedDB keys every 1.5s; defer EPG hydrate on the library home route; gate home discovery shelves behind the first user interaction.
- **Desktop home auto-load** — recommendation shelves no longer auto-fetch on fine-pointer desktop; use the “Load recommendations” prompt instead.

### Changed
- Slim catalog fetches use `res.json()` directly (no worker round-trip for small payloads).
- IndexedDB EPG hydration yields to the main thread between batches.

## [0.2.24] — 2026-06-13

### Fixed
- **Chrome freeze on initial load** — home rich shelves, search, detail “similar titles”, and live category settings no longer download full provider catalogs to the browser.
- **Catalog JSON parsing** — always prefers a Web Worker when available so large responses do not block the main thread.

### Changed
- **Home recommendations** — use server discovery shelves and slim catalog counts instead of client-side top-rated / newest picks over full VOD and series arrays.
- **Search** — VOD and series queries hit paginated `/api/*/items?q=`; live name search uses a capped channel sample with chunked indexing.

## [0.2.23] — 2026-06-13

### Changed
- **Movies & Series grids** — initial load is 120 titles per request; “Show more” (and scroll) fetches additional pages from `/api/vod/items` and `/api/series/items` instead of pulling 600 rows up front.

## [0.2.22] — 2026-06-13

### Added
- **Server discovery shelves** for Movies and Series — `/api/vod/discovery-shelves` and `/api/series/discovery-shelves` return pre-built shelf rows (top rated, newly added, for you, TMDB trending, genre rails).

### Changed
- **Movies & Series browse** — discovery rows no longer trigger a client-side 800-item catalog preview fetch; shelves are assembled on the VPS from the disk-cached bundle.

## [0.2.21] — 2026-06-13

### Added
- **Slim VOD/series catalogs** — `/api/vod/catalog` and `/api/series/catalog` can return categories + counts only (`slim=1` or `x-*-catalog-slim: 1`).
- **Paginated item APIs** — `/api/vod/items` and `/api/series/items` with category, search, sort, offset/limit, and id lookup.
- **Movies & Series pages** — browse via slim catalog + server-paginated grids instead of shipping full provider catalogs to the browser.

## [0.2.20] — 2026-06-13

### Fixed
- **Library / browse freezes on Chrome and desktop** — discovery EPG and catalog indexing no longer monopolize the main thread on initial load; VOD search indexes build lazily in chunks.

## [0.2.19] — 2026-06-13

### Fixed
- **Player close freeze** on TV, Fire TV Silk, and some mobile/PC browsers — teardown no longer blocks the main thread; history cleanup and browse remount are deferred; exit control stays reachable when controls auto-hide.

## [0.2.18] — 2026-06-13

Production release bundling P0–P3 UX parity, Discord/GA/changelog/blog work, and player improvements (autoplay next, cast, transcode).

## [0.2.17] — 2026-06-13

### Added
- `useLivingRoomShell()` and `useNativeTvUa()` — split TV shell vs native TV UA (`useTvBrowser` kept as alias).
- **TvHomeHub** on rich TV home (live discovery + continue + trending).
- `npm run test:qa-checklist` — manual device QA list; `npm run test:qa` runs checklist + P0 smoke tests.

### Changed
- **iPad policy** — tablets no longer auto-enter TV shell from coarse pointer alone.
- Bottom nav — larger tap targets (`min-h-12`, `size-6` icons).
- Live guide — compact 6-hour / narrower channel column in phone landscape.

## [0.2.16] — 2026-06-13

### Added
- Phone player — **Schedule** (EPG) and **Picture-in-Picture** controls on small screens.
- Top bar — page title on phones; icon-only playlist switcher below `sm`.

### Changed
- Movies & Series on TV — shelf-first browse with remote-friendly rows; full grid when a genre is selected.

## [0.2.15] — 2026-06-13

### Added
- TV / Samsung live — **Guide** view with EPG grid (List/Guide toggle on couch browsers).
- Fire TV Silk — player remote-hints banner.

### Changed
- Shell navigation — bottom nav below **1024px** (phones + tablets); sidebar at desktop widths.

## [0.2.14] — 2026-06-13

### Added
- GitHub README **Featured guides** table — links to all four blog posts.
- **CHANGELOG.md** on GitHub and [/changelog](https://iptvwebplayer.org/changelog) on the site.
- Version badge in the app links to release notes.

## [0.2.12] — 2026-06-13

### Added
- Four blog guides: [weekend build](https://iptvwebplayer.org/blog/nextjs-iptv-weekend-build), [$5 VPS costs](https://iptvwebplayer.org/blog/streamly-five-dollar-vps), [Docker self-host](https://iptvwebplayer.org/blog/how-to-self-host-streamly), [Xtream vs M3U](https://iptvwebplayer.org/blog/xtream-codes-vs-m3u).
- Changelog page on the site and this file for GitHub.
- Discord community links (footer, settings, welcome email).

## [0.2.11] — 2026-06-13

### Fixed
- Google Analytics — default GA4 measurement ID when env is unset; SPA `page_view` on route changes.

## [0.2.10] — 2026-06-13

### Added
- Official [Discord community](https://discord.gg/QGFKJt9t7A) linked across the site.

## [0.2.0] — 2026-06-01

### Added
- Autoplay next episode overlay for series.
- Catalog sort toggles and genre bars on movies/series.
- Playback speed and audio track selection in the player.

### Fixed
- VOD transcode seek/resume and MKV/HEVC browser fallback.
- Live Trending on TV shelf EPG hints and cache TTL improvements.

## [0.1.0] — 2026-05-01

First public Streamly release. These notes were first published as 1.0.0. That number is saved for a later release.

### Added
- Xtream Codes and M3U login with proxied HLS playback.
- Live TV shelves, movies, series, global search, custom HLS player.
- TV browser layout, D-pad navigation, and TV pairing PIN.
- Three-tier EPG fallback and optional TMDB artwork.
- Docker Compose, SQLite accounts, MIT license.

[0.2.14]: https://github.com/kvnpyy/streamly/compare/v1.0.0...HEAD
[0.2.13]: https://github.com/kvnpyy/streamly/compare/v1.0.0...HEAD
