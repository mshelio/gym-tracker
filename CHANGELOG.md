# Changelog

## [Unreleased]

### Added
- Automatic backups: on Chrome and Edge, pick a file once (for example in a folder that syncs to the cloud) on the Data page and a fresh backup is written there after every workout. Other browsers keep the reminder on Today, now weekly instead of monthly.
- A plate calculator: for barbell lifts, the set sheet shows which plates go on each side of a 20 kg (45 lb) bar.
- Warm-up sets for any heavy lift: one tap adds the bar, then about 50%, 70% and 85% of your working weight. Warm-ups don't count toward records.
- Stalled lifts: when a lift hasn't set a new best in its last three sessions, the workout offers a lighter day at 90%, and Progress says so.
- Your own notes on each exercise (seat height, grip), shown on it every workout. Notes go into backups as an optional note on each exercise setting.
- Last week's summary on Today from Monday to Wednesday: workouts, cardio, weight lifted, new bests, and the most and least trained muscles.
- Workout-day reminders: a notification at the time you choose on days your weekly plan has a workout and nothing is logged. Needs the installed app in Chrome or Edge.
- Cardio logging: activity, minutes, and optional distance and calories, saved to History and backups like any workout (an optional cardio field on the session).
- Chest, upper arm and thigh measurements next to waist, with charts, and progress photos that stay on this device and are not in backups.
- Home-screen shortcuts for the installed app: Start workout, Body weight and Cardio.
- Backups stay version 4: every new field is optional, so older backups still restore and older versions ignore what they don't know.
- A new look, chalk and iron: names and numbers are set in Big Shoulders Display, which reads like plate lettering, and every colour is a competition plate.
- Each workout can have a colour you pick: red, yellow, green, blue, white, none, or any colour of your own with Custom. A colour you add is offered again on your other workouts. Pick it on the workout's page or in the editor; it shows on Today, the week, Plan, History and the calendar, whose key names your workouts. Nothing is coloured until you choose, and the app no longer labels workouts push, pull or legs. Every colour, including custom ones and those on the built-in workouts, goes into backups (an optional workoutColours setting; backups stay version 4) and comes back on restore. Colours an earlier version kept on this device move into your saved data on first launch.
- The workout meter is now a barbell: each exercise is a plate on both sleeves, heaviest first, and it fills as you tick sets.
- Switching to a ready-made plan can be undone from the toast, which also says your old plan is still in Your plans.
- Training blocks on Plan: pick 4, 5 or 6 weeks, building each week and taking the last one lighter. Plan shows the week you are in and when the lighter week starts, Today says "Block week 2 of 5" or "Lighter week", and in the lighter week every lift with a working weight offers 90% with one tap. Blocks repeat until you end them, and you can take the lighter week early. The block goes into backups as an optional trainingBlock setting (backups stay version 4).
- Sets per muscle on Progress: this week's or last week's hard sets for each muscle against a target band (10–20 a week by default, 6–12 for beginners, or 15–25), with helper work at half, and a line saying how many muscles are in range and which have the least. The target goes into backups as an optional volumeTarget setting (backups stay version 4); a block or target set before this moves into your saved data on first launch.
- Swap exercise is now a sheet of suggestions: the same emphasis first (upper chest for upper chest), then the same muscle, then the workout's own alternatives, closest movement and compound-for-compound first. Suggestions fit the equipment you chose in setup and leave out what is hard on an area you go easy on; search finds any exercise. Each exercise keeps its own history, a swap keeps the slot's sets and rep range, and in your own workouts "Use in this workout from now on" makes it stick, keeping the old exercise as an alternative. Workout alternatives are no longer lost when you edit a workout. Backups are unchanged.
- Any exercise in the library can be added to one of your own workouts with Add to a workout.
- Settings › You can change your goal, where you train, days a week and time per workout, as well as your experience.
- Ten ready-made plans on the Plan tab, from full body for beginners to dumbbells at home, no equipment, one kettlebell, upper and lower, push pull legs, barbell strength, glutes and legs, and shoulders and arms. Picking one adds its workouts and its week, and plans that suit your setup answers come first.
- Setup now asks your first name and body weight (both optional), how much you've lifted before, and up to two areas to focus on. Today greets you by name, and the weight starts your body log.
- Setup and Settings let you go easy on knees, lower back, shoulders or wrists: exercises that load them are swapped for gentler ones in suggested workouts and ready-made plans, and each swap says what it replaced.
- Settings has a You section to change your name, experience, focus and areas to go easy on. These stay on this device and are not in backups.
- Plan › Exercises now lists 935 exercises: the 206 curated ones plus 729 from the free-exercise-db library (public domain), with stretching and conditioning moves. A type filter (strength, stretching, conditioning) sits above the muscle filter. Library exercises show their English name in French and Arabic for now.
- Each exercise shows how to do it: a photo of the start and the end of the movement, and numbered steps. 202 of the 206 curated exercises have photos now (62 before). A photo of a related movement says so.
- First-run setup asks what you're training for (build muscle, get stronger, or get fit), which sets reps, sets and rest time, with each goal explained in plain words.
- First-run setup asks how many days a week (2 to 5) and how long each workout can be (30, 45 or 60 minutes), then builds a full-body or upper/lower week and puts it on the calendar from today.
- The equipment step offers quick presets (a full gym, at home with dumbbells, no equipment), and each piece of equipment has a photo and a one-line description.
- The welcome now asks **Do you already have a plan?** after language and units. If you do, you start with an empty plan. If you're new, it asks **What does your gym have?** (machines, cable station, dumbbells, barbell and rack, pull-up bar) and builds your first full-body workout from what you tick: one exercise each for legs, push, pull, hinge and core, with body-weight moves filling any gap. The last step lists the workout before you start. Tick nothing and you get the standard Full body workout. The ready-made Upper/lower and Push / Pull / Legs plans are still under Plan.
- The 206 built-in exercises show their names in French and Arabic, in the words gyms use (Développé couché à la barre, ضغط الصدر بالبار), everywhere a name appears: Today, the workout, its summary, History, Lifts, Progress, Plan › Exercises and workout details. Search and name suggestions match the translated name or the English one. Only the display changes: workouts, history and backups keep the English name, so nothing logged before is affected and backups stay version 4.
- Plan › Exercises names each exercise's equipment in French or Arabic as well (Barre, Haltère, Poulie; بار، دمبل، كابل), and searching for an equipment word in either language finds its exercises.
- Exercise photos describe themselves to screen readers in French or Arabic, using the translated exercise name instead of the photo library's English caption.
- The last welcome step has Back, so you can change the plan you picked; the plan is saved when the welcome ends.
- Discarding a workout can be undone for a few seconds from the message that confirms it.
- The review names a set saved at 0 in an exercise that was otherwise loaded, so it can be fixed before saving.
- Screen readers hear when a rest starts and when it ends, without the countdown being read every second.
- On a wide screen (1200px and up), Today, Progress, Lifts, Body and Settings use a second column: the workout beside the week and your numbers, insights beside the charts, the lift chart beside its records, preferences beside your data. Phones and narrower windows keep one column.
- When a search in Plan → Exercises finds nothing, **Add "<name>" as a new exercise** opens the muscle picker for it. Once you choose its main muscle it joins the list under that muscle.
- Metric or imperial. The welcome asks "Metric or imperial?" (kilograms and meters, or pounds and yards) instead of kilograms or pounds, and Settings has a **Units** row in place of "Default weight unit". It sets the unit for new workouts; sets already logged keep theirs.
- Distance exercises can count yards as well as meters: "Count each set in" offers Distance (meters) and Distance (yards), with your unit system's first. The unit is saved with the exercise as an optional `distanceUnit` ("yd"; absent means meters), so backups stay version 4 and everything logged before stays in meters. Last time's distance is converted when the units differ.

### Changed
- Changing a set's weight and ticking it logs last time's reps shown in the row, instead of asking for them.
- A stalled lift gets one piece of advice: "Use 90% today" replaces the progression hint, sets every working set to 90% of last time's top weight once (tapping again changes nothing), and offers Undo. The saved summary calls it a lighter day rather than a step back.
- Warm-ups are a single line above the sets. Adding them no longer shifts last time's numbers on the working sets, and they don't count toward the sets done, the weight lifted or the review's unticked sets.
- Automatic backups follow every change, not only workouts. Phones that can't keep a file get a Share a backup button on the Data page and in Today's reminder. The Data page says photos and your You answers stay on the device.
- Last week's summary uses big numbers like the workout card and says when a muscle got no work. Log cardio sits with the workout card's other choices.
- Setup no longer asks for a name and body weight; both are in Settings under You and the body log. New setups have 9 steps, or 4 with a plan of your own, and the last step's buttons no longer cover the plan.
- Reminders can't be switched on for a plan without weekdays, and say why before asking for permission.
- The body weight field shows your last weight as a note under it, not as a grey value Add entry wouldn't take. Single-entry measurements wait for a second entry before getting a chart.
- Each home-screen shortcut has its own icon. Plate chips are sized like plates. One wording for "not backed up yet" everywhere.
- Editing a built-in workout keeps its name and your units, and is titled Edit and the workout's name. If the workout is in your active plan, the plan uses your edited version from then on.
- A workout's colour is one row on its page and in the editor; tap it to choose. Picking closes it, and custom colours are named by the workouts that use them. "No colour" leaves lists unmarked.
- Very light and very dark colours, and yellow and white on the light screens, get an outline so they stay visible.
- The finish screen says Workout saved, with how many planned sets you did, when you stopped early, and its barbell shows the plates you didn't load as outlines.
- On a repeating plan the calendar counts workouts this month instead of a percentage of planned days, and a logged day is filled in its workout's colour as on Today's week.
- The set menu starts with the weight, which shows what ticking will log, and folds set type, effort and rest under one line. Rest after a set uses the same choices as the other rest settings.
- Exercise options puts the superset switch first and folds unit, counting and defaults under one line.
- Ready-made plans shows the plan you're on and the ones that suit your answers; the rest are under More plans, grouped by days a week.
- A rep target you still have to type sits in a dashed box; a number that ticking will log looks pencilled in.
- Finish stays quiet until you've done a set. On a computer, Enter in a set's weight or reps ticks it and moves to the next set.
- Built-in workout names follow the language, Lifts calls its third record Most volume in one session, and its fine print moved behind What these numbers mean.
- The workout, the review before finishing and the summary are always dark, whatever the theme.
- Logged days on Today's week take the colour of the workout you did, if it has one.
- Ready-made plans marks the plan you're on as Your plan now, switches to a plan you already have instead of adding it twice, and gives only the best match a primary button.
- The Plan tab calls everything a plan: Your plans lists your saved plans first, with the ways to make a new one underneath.
- Setup starts with a full gym ticked, uses tick boxes for equipment, and builds alternating Full body A and B workouts for two or three days a week.
- An exercise's details show its photos and steps first; editing its muscles is a quiet link at the end.
- On wide screens the muscle filters in the exercise library wrap instead of scrolling sideways.
- Suggested workouts from setup follow your experience: beginners start on machines and cables, and experienced lifters get free weights first with an extra set on the big lifts.
- Exercise photos are no longer part of the app download. The photos of the workouts in your plan download once the app is installed, so the gym still works offline; any other photo downloads the first time you open it and is kept.
- Plan › Workouts is one list instead of a grid of identical cards. Each row has a coloured stripe for the workout type, the name, how many exercises and about how long it takes, and when you last did it (or Not done yet).
- Workout complete says what happened in a sentence ("6 sets logged across 2 exercises in 41:20, 3,240 kg moved") instead of a row of big numbers.
- Text uses nine sizes, from 12 to 72 pixels, instead of twenty-three. Some small text is a touch larger.
- Corners use four sizes: round for pills, 22 for panels, 12 for controls and 6 for small marks.
- Removed the labels that only repeated what followed them: This workout, Default program, and Quick log above Body weight.
- The session review leads with a sentence ("3 sets logged across 1 exercise, 1,680 kg moved") instead of a row of big numbers.
- A top set below last time's now reads "Top set 1 rep short of last time".
- On desktop, Muscle balance spans the page below the summary and analytics, with the figures beside the bars.
- The weekly volume chart runs left to right in every language, bars and dates together.
- The Plan overview drops the "Active schedule" label above the schedule's name.
- The pop when you set a record settles gently instead of bouncing.
- The session's top menu is now labelled Workout, so it is no longer confused with each exercise's Options.
- Workout options is calmer: Stop and Reset timer are small, quiet buttons, and the superset rests use the same choice list as rest between sets.
- A workout's detail page offers Edit workout, and says when editing a built-in workout saves your own copy.
- In English, "1RM" is now written "one-rep max".
- The History List and Calendar switch is a small text toggle beside its heading instead of a second row of tabs.
- Someone who says they already have a plan now sees "Enter your first workout" on Today, with Create my own workout as the main button.
- Saving a workout with most of its sets still to do asks before moving a repeating plan on; by default that workout stays next.
- On the setup's equipment step, the chosen place is filled in and each picked piece of equipment shows a tick.
- Setup's last screen explains why smaller moves use a few more reps than the goal's range.
- The last setup screen shows the whole week and every exercise with its sets and reps before you start.
- The welcome fades into the app instead of cutting from dark to light.
- Today's week strip says what its marks mean: Logged, Planned, and Planned but not logged.
- The workout's menu button reads "Options" beside its icon.
- Plan › Exercises is a plain list under its count and muscle filters, without a collapsible wrapped around everything.
- A workout's detail puts each Video link on its sets line, and "Start workout" fits on a phone; the two buttons stack on a narrow screen.
- Chart labels land on round numbers.
- Restoring a backup uses a "Choose backup file" button instead of the browser's file field.
- The tour leaves room above what it points at, so a page's title isn't cut off.
- Checkboxes in the set options and Settings are 24px.
- Lifts' chart sits on the page like the sections below it, without its own card.
- On a wide screen Plan uses the same width as Progress; the schedule keeps a reading width.
- Progress shades the muscle map by hard sets in ink, like its bars, so blue only means what today trains.
- Every finished workout ends on the loaded barbell; it only throws chips for a new best or a milestone.
- Changing today's workout is called "Switch workout" everywhere.
- Rest is called "Rest between sets" in Settings, Session options and an exercise's options, and every rest field counts in sec.
- Session options drops its duplicate "Rest" heading and shows Stop timer and Reset timer under "Workout timer" instead of folding them away.
- "Muscles worked" in an exercise's options opens like the app's other sections, with a 48px row.
- Lifts says "Best estimated one-rep max" and opens on the lift you trained most recently.
- Reps in reserve explains its scale: 0 is nothing left; 1 to 3 is a hard set.
- Today's card for a workout in progress says "In progress" or "Paused" instead of "In progress: Training".
- A finished rest shows 00:00 and clears itself after a few seconds, so it doesn't cover the next set. Its buttons are 48px tall.
- The set sheet says what ticking an empty set will log, instead of "Nothing entered yet".
- Once you've logged a working set, the weight suggestion stops offering a different weight and says what you're lifting today.
- The finish names the top set in every comparison and says when a lighter top set came with more total volume.
- On a wide screen the body weight field in Body has room for its number.
- Data and backups speaks plainly: "Export a backup file", "Add to what's here" or "Replace everything here", and pasting a backup as text folds away under its own heading. Its sections are ruled like Settings, without icon boxes, and the page name is in sentence case.
- Exercise photos are shown in greyscale, so on Today, in a workout and in the exercise list they read as ink on paper instead of being the loudest colour on screen.
- A workout's detail gives each exercise one small Video link instead of a large button and a separate photo line.
- Lifts shows the best estimated 1RM once, in the chart at the top; the records below no longer repeat it, and the explanation lives in "What these numbers mean".
- The calendar says "Planned days done" instead of "Adherence", and its note reads "Days without a log don't count as missed."
- Starter workouts are named in sentence case ("Full body") and in the interface language.
- A body entry's Delete is a quiet link beside the entry instead of a row of outlined buttons.
- On a wide screen every view starts at the same edge beside the sidebar, and charts are drawn at the width they're shown so their labels stay at 12px.
- The sets come first on the workout card: the muscles an exercise works moved under "Muscles, form and video", and the suggestion is a plain line instead of a box inside the card.
- Buttons say what they write: the suggestion's button reads "Use 80 kg", and "Fill from last time" is "Copy last time".
- An untouched set shows an empty box; the check appears only once the set is done.
- Session options lead with rest, since the toolbar already pauses and resumes the workout; stopping the timer folds below it.
- The set options show the weight between − and +, say "Nothing entered yet" instead of "— kg × —", explain reps in reserve, drops and failure in a line each, and fold failure and the PR attempt under one heading.
- Workout complete compares each lift with the last time you did it ("+2.5 kg on your top set", "Same as last time") and shows the session's volume next to its duration, sets and exercises. The "Session saved" message sits at the bottom, clear of the heading.
- "View history" is "History" and "Rest today instead" is "Rest today", so neither wraps.
- When the least-trained muscles had no hard sets at all, the insight says so in a sentence, and Muscle balance lists the muscles not trained in the range.
- Data & Backups says it in one line, as Settings does: what's on this device, then when you last exported ("Last exported Dec 4. Check that the file is saved somewhere safe."). Starter workouts and your own are counted together as "saved workouts".
- The starter program file folds away under "Starter program file" on the Data page, since it's rarely needed.
- Units read "Metric" and "Imperial", with a line underneath saying what each uses. Body weight's hint is your last entry instead of a fixed number.
- In Arabic, weights are written كغ and رطل, in sentences and in the set table's heading.
- The tour's first step rings the week together with the workout, and on a phone it scrolls the ring clear of the tour card.
- Everyday controls settle without a bounce; only a new record still pops.
- On a wide screen Today's week runs across the top, with the workout on the left and the muscles, body weight and last session beside it, so neither column ends in a gap. On Progress, the muscle list sits under the figure in the narrower column, so its bars have room.
- Personal records and Settings read as ruled lists instead of grids of boxes. Each record says when it was set, and Most reps says at what weight ("8, at 62.5 kg, Sun, Nov 1").
- Progress's date range is labelled "Date range for the charts below", since the summary at the top always covers the last four weeks.
- On Today's week, a rest day is a short rule instead of the word "Rest", so the training days carry the marks. On a phone, the muscle figure takes less width so its explanation reads in longer lines, and a first run no longer says "Everything is recovered" before anything has been trained.
- History's consistency grid draws the weeks before your first session in dashes, so they don't read as missed weeks.
- A personal record is drawn in ink, not red: the PR badge, the "New best" panel and the ticked record set no longer share the colour used for errors, warnings and deleting.
- A new record is announced once, in the exercise's "New best" panel, instead of also in a message over the session toolbar.
- The suggestion above the sets says where it came from once today's sets pass it ("From your last session. Today you've already lifted 220 lb.") instead of contradicting them.
- The rest bar is one line: the time sits beside −15s, +15s and Skip rest, so the next set stays in view while you rest. The rest timer drops its filler lines, and every rest control writes seconds the same way ("−15s", "Rest after (s)").
- Session options lead with one Pause or Resume button. Stop and reset fold under "Stop or reset the timer", and the date and notes under "Date and notes". In a set's options, the drop-set settings fold under "Drop sets" (open for a drop set), and "Rev. drop" is spelled out.
- The review labels its notes "Notes", as Session options does, and no longer says "Saved on this device" under Save session before anything is saved; on a repeating plan it says "Saving moves PPL on to Push A."
- A collapsed exercise shows its target ("3 sets, 6–8 reps") and its progress once, in the badge, instead of the set count twice.
- Today knows when you've trained. After you save today's workout it says **Done for today** with the session's sets and what's next on your plan ("Next up: Pull A, Monday"), with **View session** first and **Train again** a step down, instead of offering the same workout again. Workout complete names that same next workout.
- Muscle balance counts helper work at half, as the insights above it do, so the two agree and muscles worked mostly as helpers (glutes in a squat) appear. The muscle insight says it covers the last four weeks.
- A calmer Progress overview. Volume is written in plain units ("9,660 kg lifted a week", "Volume (kg)") instead of "kg·reps", and its definition says what it is: the total weight you moved. Big numbers have thousands separators.
- The date range and Filters sit once at the top of the page, above the sections they set, instead of inside Training analytics with a sentence explaining their reach. "What these numbers mean" appears once, at the top of Overview and of Lifts, so the terms are explained before the numbers that use them, instead of in three cards.
- Bars, muscle-balance meters, consistency days and strength gains are drawn in ink rather than cobalt, so colour is left for workouts and warnings.
- Consistency starts on a Monday, labels its rows (Mon, Wed, Fri, Sun) and doesn't show days still to come. It is hidden until you've logged a session.
- A shorter first run. The welcome counts its last screen too ("1 of 4" to "4 of 4"), and the walkthrough has five steps instead of ten (Today, your plan, Progress, Settings with backups, and your first workout), each describing only what's on screen.
- The tour's last button says **Got it** (it said "Start training" but only closed the tour), Settings → Help says five steps, the schedule step matches your plan (a weekly plan, a sequence, or none yet), and the Settings step says "this device" rather than "this phone".
- Today's week no longer marks workout days before you started using the app as "planned, not logged". The start is the day you finished the welcome, or your first logged session if that's earlier.
- The backup reminder on Today waits until you've logged three sessions, instead of appearing on day one.
- Workouts without a Push, Pull or Legs type (Full body, for example) no longer carry an "Other" label.
- An exercise card leads with one suggestion ("Stay at 85 kg", with Fill). Last time and the weights to beat your best sit under **Last time and your best**, one tap down, so the sets start higher on the screen. A new best still shows as soon as you log it. With no history, the card says so once instead of also showing "No load suggestion".
- Progress → Overview is the summary, weekly volume and muscle balance. Recent strength moved to Lifts, under the records, and Consistency to the top of History.
- Rest lengths read the same in Settings and Session options ("1 min 30 s", not "90 seconds" in one place). The workout date and notes have the same labels on the review and in Session options: **Workout date** and **Notes**.
- An empty History has a **Go to Today** button.
- The welcome counts "Setup 1 of 4" and the walkthrough "Tour 1 of 5", so the count no longer seems to start over.
- Every bottom sheet has a Close button (✕) in its header, so you don't have to know to tap outside or drag it down.
- The Settings button turns solid while you're in Settings, like the current tab.
- In Switch workout, "Up next" is a light blue fill, so it no longer looks the same as the keyboard focus outline.
- The session bar's menu is ⋯, so it no longer shares the sliders icon with an exercise's Options button.
- The welcome screens are a flat dark floor, without the blue halo behind them or the glow under the chosen unit plate.
- The plate behind Today's workout carries its lettering at the lower left, so it no longer runs under the workout label at the top.
- Sentences no longer end on a line with a single word, as "weekdays" did under the schedule name in Plan.
- Settings → Your data is one line: what's stored and when you last exported a backup ("Not backed up yet, so this browser holds the only copy"), with a note only if the browser may clear it. Data & Backups drops the paragraph that repeated the same warning.
- Plan → Exercises opens with one line: how many exercises there are, grouped by the muscle they train most. The YouTube note sits under each video link instead. Exercises without muscles are grouped under **Not linked**, the same words as the Link muscles button.
- "est. 1RM" is written out as "estimated 1RM" on Lifts, in the chart, in records and on the exercise card.
- Workout complete scales with the session. A new best names it ("New best on Barbell row") above the records and loads the bar; so do your first workout, your 10th and every 25th. An ordinary session gets a calm confirmation without the bar.
- In Arabic, lists use the Arabic comma (،). Built-in exercise names are still English in French and Arabic; they're now marked as English, so they keep their reading order inside Arabic text and screen readers read them as English.
- A body entry saved without a unit (from an older backup) shows in your body-weight unit rather than pounds. Importing a version 1–3 backup uses that backup's own body-weight unit for such entries when it has one.
- History is a plain list: rows divided by lines, with a small workout-colour dot in place of a card with a coloured stripe. A set's notes read "60×8 (failure, 90s rest)" rather than being joined with dots, and a few other dot-joined lists use commas.

### Fixed
- Exercise photos no longer turn black during a workout in the light theme.
- Editing a built-in workout as a metric user no longer switches the copy to pounds.
- The rest bar no longer covers Next after an exercise's last set, and Next scrolls the new exercise's name clear of the header.
- The editor's column names stay in view while you scroll its exercises.
- The weekly volume chart names its average under the chart instead of over a bar, small numbers use Instrument Sans so a 1 can't read as I, the Plan switch on a wide screen is as wide as the plan, and the library's muscle filter fades at its edge and steps aside when nothing matches.
- History's list and calendar switch looks like the app's other switches, the setup watermark steps back on its list steps, "3 / 15" on Today stays on one line, and Arabic keeps Skip rest on one line.
- Muscle counts in the exercise library now follow the type filter and the search, and muscles with nothing to show are hidden.
- Setup asks you to check a body weight that looks unusual before saving it.
- The tour no longer says the library has over 200 exercises, and names the Data and backups section correctly.
- The New badge in setup is translated, and the focus and go-easy chips say which group they belong to for screen readers.
- Middle dots are gone from the remaining labels, such as Next: in a workout and the YouTube note.
- Logged sets such as "80 × 7" no longer break across two lines.
- The weekly volume average label no longer sits on top of the tallest bar.
- "Back to plan" uses the same drawn arrow as every other Back button.
- Body weight and waist errors now appear under the field, which is outlined and focused, instead of as a toast.
- The session timer no longer crowds the Workout button on narrow phones.
- On phones, an exercise's name in the workout editor has its own full-width row instead of an 80-pixel box.
- New workouts now start in the unit chosen in Settings instead of always in lb.
- Tour step 1 no longer covers the Start workout button, and step 2 includes the Schedule, Workouts and Exercises tabs it mentions.
- The Back and Skip the tour buttons on setup's last screen no longer float over the exercise list.
- Ticking an empty set after you've logged one today uses today's weight, not last time's: two sets at 62.5 kg and a tick on set 3 now logs 62.5, as the row shows.
- Changing a ticked set to a weight far above anything you've logged asks you to check it, as ticking one does.
- On a wide screen the workout, the review and the summary sit in the middle again.
- The last welcome step's buttons fit on a phone: Back and Skip the tour sit above a full-width Show me around.
- When a rest ends, the rest bar says "Rest over" with a single Dismiss button, instead of offering to skip a rest that was already over.
- While resting, the page scrolls far enough that the rest bar no longer hides the Next and Add set buttons.
- A suggestion read from history logged in the other unit lands on a load you can put on the bar (175 lb, not 176.37 lb), and Fill writes that load.
- "Last time" and "Fill from last time" find an exercise logged under another name for the same lift, as the suggestion above them already did.
- Settings and Data & Backups count every workout in Plan, so choosing a starter no longer reads "0 saved workouts".
- In Arabic, the weekly volume chart's labels sit under the bars they describe, and every weight on every screen is written كغ or رطل.
- A set ticked with 0 reps says "Reps must be at least 1." instead of asking for reps that were typed.
- Body weight follows the Units setting, so the weight and waist fields no longer disagree.
- Typing only the reps on a set that shows a suggested weight logs that weight, as ticking an untouched row does, instead of saving the set at 0 kg.
- Right after a workout, Today no longer warns that the muscles you just trained are recovering and suggests switching workout.
- Progress insights only compare weeks you were training in: a new lifter no longer sees "Volume is up 78%" from an average over weeks before they started, and sessions a week are averaged over the weeks since you began. Lifts with no load (a hanging knee raise) no longer "level off at 0 kg", and the strength insight gives its real span instead of always "eight weeks".
- A set that can't be logged says why under its own row, and the field is marked: "Reps must be a whole number, 1 or more." for −5, instead of "Enter reps" in a toast at the top of the screen. Typing a correction clears it.
- A rep target in an empty field ("5–8") is drawn lighter and smaller than last time's numbers, so it reads as a hint rather than something already typed. Ticking it says "Type the reps you did. The target is 5–8." instead of "Enter reps before completing a set."
- When nothing is ticked, the review says so in one sentence ("You didn't tick any sets, so every set with reps will be saved. To save only some, go back and tick them.") instead of pairing "Nothing is ticked, so they're included" with a checkbox that was checked but locked.
- Unticked sets that will be saved get the same heavy-weight check as a tick: Finish takes you to the set first, and ticking it there logs it.
- Waist follows your units: under Imperial the Body form asks for inches and the list and chart show them ("34 in waist"). It's still stored in centimetres, so switching units converts old entries and backups are unchanged.
- The blue behind white text in the dark theme and on the welcome screens is a shade darker, so button labels reach 4.5:1 contrast (they were 4.3:1).
- An assist machine's counterweight no longer counts as weight lifted: assisted pull-ups add hard sets but no volume on Progress, History or the review, and they're left out of "is up" and "has stalled" insights, where more assistance would read as a stronger lift.
- The least-work insight counts work as a helper muscle at half a set, as Muscle balance does, and says so, so a squatter's glutes aren't "0 hard sets".
- A weight far heavier than anything logged for that lift (or over 500 kg / 1,100 lb) is questioned once; tick again to log it anyway.
- Finish names the set that needs fixing ("Check Barbell row set 1: …") and opens it, instead of focusing the first field on the page.
- History shows volume in the unit chosen in Settings, or, before one is chosen, the unit most sets were logged in, instead of falling back to pounds: a kilogram lifter no longer sees "3,307 lb" on a card whose sets are in kg. Timed and distance sets no longer add to it.
- "1 set logged" and "1 exercise" on the review and finish screens, not "1 sets" and "1 exercises".
- Numbers in sentences have thousands separators in English too (48,221).
- The review screen shows "Use today" only when the date isn't today, with the date written like the rest of the app.

## [v1.5.0] — 2026-12-03

A first-run welcome and walkthrough, French and Arabic, and a pass over every screen from a design critique: quicker set logging, clearer Progress, empty screens that say what to do, accessibility fixes and a wider layout on desktop. Backups stay version 4, and v1–v4 backups still import. Release notes: [v1.5.0](https://github.com/mshelio/gym-tracker/releases/tag/v1.5.0).

### Fixed
- In the light theme the muscle figure no longer fades into the page: resting muscles are a darker grey, and the body has a darker, thicker outline. The dark theme is unchanged.
- Accessibility: pinch-zoom is no longer blocked. Fields, dropdowns, outlined buttons and chips have outlines that reach 3:1 contrast in both themes. The smallest text is now 12px, and range chips, muscle chips and several small controls are at least 44px tall.
- Accessibility: trend charts are drawn at phone width, so their axis labels are a full 12px on a phone, and the latest value is written next to the last point. Empty days in the Consistency grid have a visible outline. The Progress summary marks good news with a tick and things to watch with a triangle, in status colours rather than the workout colours. Paddings that were set per side now mirror in Arabic.

### Changed
- Wide windows: History is a table with Workout, Date, Sets and Volume columns, and a workout lays its exercises out in two columns. The sidebar shows the app's tally-mark icon and "Gym Tracker" (it showed a lightning bolt and "GymTracker"), and Settings is highlighted there like the active tab when it's open.
- The author footer with contact details appears only at the end of Settings, not on every screen.
- Plan → Schedule: each day or step is a row with a chevron that opens the week or sequence editor, and **Manage schedules** moved from the card's header (where it wrapped) to below the plan.
- Workout cards mark their type with a plate-coloured dot before the label instead of a coloured stripe down the side. Section headings use the body typeface, so each screen has one display headline.
- Settings: the preference rows sit directly on the card, divided by lines, instead of cards inside a card. App updates shows the version, such as "Version 1.5.0", with the build underneath, instead of a raw build code, and Your data lists its counts as a sentence.
- Welcome: Arabic lines up with English and Français, languages not chosen are in a light grey that reads clearly, and the plan badges on step 3 use the plate colours. On phones, the tour card sits above the tab bar so the tabs it describes stay visible.
- Progress: the 4W/12W/1Y/All pills are now one **Date range** menu inside the Training analytics card, with a line saying it also sets Recent strength and Muscle balance. On Lifts, the range and the exercise picker sit inside the lift card.
- Progress: each section has a **What these numbers mean** disclosure that defines hard sets, volume (kg·reps) and estimated 1RM. Estimates and changes are rounded to one decimal place, session volume to a whole number, and the lift card no longer repeats its unit or the heaviest set.
- Today's week strip shows workout days as dots in the workout's plate colour, and a workout day that passed without a session as a hollow ring, with a "Planned but not logged" note. The session count is no longer link-blue.
- Today's **Swap workout** and **Rest today instead** (or **Train today instead** and **Mark rest complete**) sit side by side in one quiet row, each with its own icon. The line above the workout names the plan on its own, and a repeating plan reads "step 2 of 4 in <plan>".
- Exercises without a photo show a plain dumbbell tile instead of "No photo", and Today's exercise strip shows only real photos. The muscle figure on Today is a little larger.
- During a workout, the exercise menu is an **Options** button and the session menu has a sliders icon, so the ⋮ menu is only on sets. The clock shows a pause or play icon for what tapping it does. Closed exercises have a chevron, and the set count of a started exercise is darker than one not yet started. Once every set is ticked, an **All sets done** section with **Finish and review** appears under the last exercise, and the header reads the last exercise rather than "Exercise 1".
- A finished workout leads with any new personal records, above the totals, and the loaded barbell throws its confetti again.
- The exercise library and workout details say once, at the top, that video links open YouTube in a new tab, instead of under every exercise.
- On a rest day Today always shows the recovery figure: the muscles still recovering and how long they have left, or "Everything is recovered." The recovering key appears only when something is recovering.
- Settings and data are plainer and safer. The save status reads "Saved on this device". Replacing all data with a backup is confirmed in the page, with a count of what will be lost, instead of a browser dialog. Deleting a body entry takes one press and offers **Undo**. The Settings button is a gear, the Filters button has a filter icon, and rest times read "1 min 30 s" so they fit the dropdown.
- Empty screens say what to do next. With nothing logged, Progress shows one message and a **Go to Today** button in place of four empty cards and the filters. An empty Plan explains what a schedule is for and offers **Set up a schedule** and **Browse workouts**. On an empty Today the recommended start is a labelled **Start with Full body** button.
- History can be narrowed to one workout, and its rows read "1 set" rather than "1 sets". Rows show volume in your default weight unit, whatever unit each session was logged in, so sessions can be compared down the list. The hard-set count is shown only when it differs from the set count.
- Long lists are easier to scan. In the exercise library each exercise is one line (name, main muscle and equipment) that opens on tap to show its muscles, the edit link, the video search and the photo. History is grouped under month headings with a session count. Plan → Workouts lists the workouts your active schedule uses first, then the others.
- The gym look of the welcome now carries into the app, on the same light Chalk design. The Today card shows the day's plate, in the workout's colour for push, pull and legs and plain iron otherwise. The session's progress meter is a bar that loads one plate per exercise as its sets are ticked. A finished workout ends on the loaded barbell.
- Logging a set is quicker and clearer. Ticking a set you haven't typed in logs the numbers from last time, which the row already shows in lighter type; a row you have started typing in is never filled for you. Entered numbers now look different from suggestions, the tick box has a stronger outline, and the set options button is a full-size touch target.
- "Copy last sets" is now "Fill from last time", and is switched off for an exercise with no history.
- In an open exercise, the set count and target each appear once, and the form video and photo sit behind one line under the sets.

### Added
- A first-run welcome for new users: choose a language, pick kilograms or pounds, and choose a starting plan (full body three days a week, upper and lower four days a week, Push / Pull / Legs, or set it up yourself). The plan starts on the day it is set up. Anyone who already has workouts never sees it.
- A ten-step walkthrough offered at the end of the welcome and replayable from Settings → Help. It covers Today, the schedule, workouts, the exercise list, the progress overview, lifts and records, history, Settings, backups and the first workout.
- The welcome has its own dark gym look in both themes: a bar that gains a plate with each step, plate-shaped kilogram and pound buttons, and a loaded barbell on the last screen.
- French and Arabic, alongside English. Settings → Language offers Auto (follows the browser), English, Français and العربية. The choice is stored on the device like the colour theme and is not part of backups.
- Arabic is laid out right to left. Directional icons mirror; charts, the muscle map and numbers keep their left-to-right geometry and Latin digits. Arabic text falls back to Noto Sans Arabic or the system's Arabic font.
- Dates and numbers follow the chosen language through `Intl`. Exercise and workout names stay as they are.

## [v1.4.0] — 2026-12-02

A mobile-first redesign around Today, Plan and Progress, plus much richer set logging. Backups stay version 4, and v1–v4 backups still import. Release notes: [v1.4.0](https://github.com/mshelio/gym-tracker/releases/tag/v1.4.0).

### Added
- Supersets of two to four exercises, saved in the workout. Each round runs in order, then rests, with a round counter.
- Drop sets with your own percentage (10–40%) and one to three drops, saved per exercise; reverse drops. Drops count toward volume, not hard sets.
- Timed holds and distance sets (seconds with a tap-to-start timer, or meters), kept out of 1RM and volume maths. Stored as an optional exercise `measure`; the amount stays in `r`.
- PR attempts: the weight that beats your best, a 50/70/85% warm-up ramp, a safety checklist, at least four minutes' rest before the attempt, and a celebration that shows your old best. Stored as an optional set `prAttempt`.
- Swap a workout with a rest day, for this week from Today or permanently in the schedule editor. This week's swaps are saved as calendar events.
- Check for updates in Settings, with the installed version shown.
- A footer with the app mark, contact links and copyright; the repository is MIT licensed.
- A new app icon: a chalk tally of sets struck through by a barbell.

### Changed
- The "Chalk" visual system in light and dark, with custom dropdowns, date picker and suggestion lists.
- The Settings button toggles back to the screen you opened it from.

### Fixed
- Updates now install reliably on iPhone home-screen apps. The new service worker fetches the app shell fresh instead of from the HTTP cache, and the page reloads when the new worker activates even if `controllerchange` never fires.
- Browser CI runs again. Jobs had failed since late November because Playwright 1.56 could not install on the new `ubuntu-latest`; they now run in Playwright's container image. Two WebKit tests avoid a Playwright WebKit crash on repeated reloads.

## [v1.3.0 – v1.4.0] — development notes

Detailed notes collected while v1.3.0, v1.3.1 and v1.4.0 were built. v1.3.0 was released on 2026-10-15 and v1.3.1 on 2026-10-16.

### Changed
- Consolidated Home and Train into Today with explicit Start/Resume and a dedicated workout session.
- Reduced primary navigation to Today, Plan and Progress; moved appearance, units, rest and backups into Settings.
- Added a workout review before saving and a completed-session summary. Template editing is separate from session logging.
- Made detailed analytics and the calendar optional disclosures; kept the floating timer contextual to active sessions and clear of offline notifications.
- Added optional v4 `preferences.defaultUnit` while preserving older backup imports.

### Fixed
- Only sets ticked ✓ are saved. Editing a ticked set's weight or reps keeps it ticked. If some sets have reps but no tick, the review before saving says how many and offers an **Include them** checkbox (off by default); if nothing is ticked, the review includes them so the workout can still be saved.
- **Copy last sets** no longer overwrites anything: it fills only empty, unticked sets, adds rows only when last time had more sets, and keeps warm-ups as warm-ups.
- Weights typed with a decimal comma, such as "72,5", are saved as 72.5. Weights that are not numbers, such as "7a", are rejected instead of being read as 7.
- Exporting a backup is never blocked by an in-progress workout. An invalid draft date, RIR or completion time is repaired or dropped in the export, and a draft that still can't be validated is left out with a note ("1 in-progress workout couldn't be included"). The recovery export benefits too.
- Separate lifts no longer share an exercise ID. Dumbbell bench, machine chest press, straight-arm and close-grip pulldowns, seated leg curl and the other variants that were catalog aliases now have their own IDs, so their history and load suggestions stay apart. Only true synonyms (such as "Bench press" or "Neutral-grip pulldown") remain aliases. Older sessions, drafts and custom workouts that stored a shared ID are re-read by name; no data is migrated.
- Saved exercise defaults are not migrated: a default saved under a shared ID stays with the main lift, and a newly separated lift falls back to its name-keyed default, then to the global default.
- Regression and browser CI now run what they claim: all six Node suites and a syntax check of every module, tag-based WebKit/Firefox subsets that cover the redesigned session, and a guard that fails when a tag selects too few tests. The Node harness also passes on Windows checkouts, and `node_modules/` is no longer tracked.

### Added
- The app asks the browser to keep its storage, at startup and after the first saved workout. Settings and Data & Backups show whether the log is protected from automatic clearing; when it isn't, the backup reminder appears after 14 days instead of 30. No new stored fields.
- Interactive detailed front/back anatomical SVG muscle maps and relative heatmaps, selectable with mouse, touch or keyboard (#81, PRs #83–#90).
- Exercise-specific primary/secondary anatomical previews, selected-muscle contributing-exercise drilldowns, and exact muscle-value table fallback; unknown exercises remain explicitly unclassified.
- The muscle figure shows individual muscle heads (biceps long and short, triceps long, lateral and medial, three deltoid heads, upper and lower chest, and the quad, hamstring, glute and calf heads). 49 built-in exercises name the heads they emphasise, shown under **Muscles worked** and in the Progress map. Work that emphasises a head counts in full for it and at half for its sibling heads; totals per muscle are unchanged.
- Today shows the figure with recovering muscles in red, fading as they recover, and the next workout's muscles outlined. Recovery is an estimate: 24 hours plus 6 per hard set, up to 72, with secondary work at half. It warns when the workout trains a muscle that is less than about two thirds recovered.
- Muscle targets corrected: rows now credit the shoulders (rear delts) and Romanian deadlifts the back as secondary, which raises those secondary totals for existing history; squat and leg-press patterns emphasise the outer and inner quads. Added back extension, farmer's carry, reverse curl, wrist curls and Y-raise, and "Dumbbell lateral raise" as a name for lateral raise. Typed apostrophes in exercise names now match.
- Body artwork adapted from `lilbuda/muscle-graph` under MIT with bundled licence and notices (`assets/vendor/muscle-graph/`); it replaces the earlier `vulovix/body-muscles` geometry. `tools/build-anatomy.cjs` regenerates `js/anatomy-paths.js`.
- Progress opens with a summary in words: sessions a week against the plan, the training streak or gap, volume against the four weeks before, the lift that grew most, one that has levelled off, and the muscles getting the least work. The weekly chart shows the average and marks the week in progress; muscle balance shows a shaded body figure and hard sets a week.
- Your own exercises can be linked to muscles from the workout editor, the session's exercise options and the exercise list, so they count in muscle balance, recovery and the body map. Links are saved in preferences as optional `primaryMuscle` and `secondaryMuscles` fields under `muscles:<name>` keys; backups stay version 4, but a build older than this one will refuse a backup that contains a link. The editor shows what each typed exercise is connected to, and its name suggestions now cover the whole exercise list.
- Four duplicate entries in the exercise list were folded into their originals and kept as names for them: Bayesian cable biceps curl, Single-leg machine leg extension, Incline chest press machine and Standing machine calf raise.
- **Switch workout** on Today and in session options, and **Discard workout** (asks twice) for a workout started by mistake.
- A starter chosen from Today is saved and opened for review instead of opening the editor.

### Changed (look and motion)
- New visual system: chalk-white page, ink text, one cobalt action colour, Instrument Sans, sentence-case labels and fewer boxed sections; the dark theme uses the same system. All dropdowns share one shape.
- First run shows one recommended start, with other starters under **More ways to start**. The empty load-suggestion box is hidden until an exercise has history.
- Motion responds to what changed on screen (new screen, sheet, ticked set, finished workout) through `js/motion.js`, and is skipped when reduced motion is requested. Sheets can be dragged down to close.

- Five-tab mobile-first navigation: Home, Train, Progress, Plan and More, with History under Progress and Data & Backups under More (PR #112).
- Focused training layout, redesigned Home/Progress summaries, and clearer schedule/data entry points (PRs #113, #117–#119).
- More robust mobile Chromium and WebKit CI, pinned Playwright dependencies, and Safari coverage for recent UX and accessibility flows (PRs #114, #116 and #125).

### Accessibility
- Improved keyboard focus retention, mobile touch/table selection, screen-reader instructions, and forced-colors styling (PRs #89–#90).
- Skip navigation, accessible mobile touch targets, rest-dialog focus and Escape behavior, accessible validation alerts, and contextual destructive-action confirmations (PRs #120–#124).

### Preserved
- Read-only visualizations continue using existing accurate muscle hard-set and volume aggregation, with warm-up exclusions, volume-only drop sets, and separate 0.5-credit secondary reporting.
- Local IndexedDB atomic saves, version 4 JSON backup import/export, and offline service-worker operation without account or cloud sync.

### Release gate
- Released as v1.3.0 (2026-10-15), v1.3.1 (2026-10-16) and v1.4.0 (2026-12-02), each after regression, cross-browser and Pages verification.

## [v1.2.0] — released

This section records the v1.2.0 release.

### Added
- Month and week training calendar, schedule projections, completed/rest/skipped status and adherence that never invents missed historical days (#16, #17; PRs #76, #77).
- Stable semantic exercise IDs and a conservative muscle/equipment catalog. Unknown custom movements stay unclassified (#18; PR #78).
- Weekly muscle-group hard-set and volume analytics with exclusive primary attribution, separately labeled half-credit secondary muscles and an Unknown category (#19; PR #79).

### Improved
- Large-history analytics optimizations and test coverage for 1,000 and 10,000-session data sets; results stay exact even as chart points are bounded (#46; PRs #74, #75).
- Editing existing sessions recomputes trends; warm-ups are excluded, valid drop sets count toward volume but not hard sets.

### Compatibility
- Data remains local-first. IndexedDB snapshot transactions are atomic with revision-based conflict detection.
- Export format remains **JSON backup v4**, retaining imports from older backup versions. Calendar event data is optional; historical no-session dates are not backfilled.
- Service worker precaches all current application modules and is regenerated from the Git object hashes of its assets.

### Historical v1.2.0 release checklist
- Confirm release-candidate regression, cross-browser Playwright, GitHub Pages deployment and production PWA smoke checks all pass at the intended release SHA.
- Export a recent v4 backup, test restore/merge and replace, verify offline update behavior and inspect Settings → Pages deployment SHA.
- v1.2.0 release actions were completed separately; this historical checklist is retained for provenance.
