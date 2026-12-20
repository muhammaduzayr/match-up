/**
 * Builds the Match-Up User Acceptance Testing survey as a Google Form in your Google Drive.
 * How to use: open script.google.com, click New project, delete what is there, paste all of this,
 * click Save, then Run. Allow access when Google asks. The links to edit and share the form
 * appear under "Execution log". Running it again makes a second copy of the form.
 * Testers can also answer the same survey inside the app (Send feedback > Take the tester survey);
 * the question numbers here match the ids in utils/uatSurvey.ts.
 */
function createMatchUpUatSurvey() {
  var LIKERT = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree", "Didn't try"];
  var form = FormApp.create("Match-Up User Acceptance Testing Survey");
  form.setDescription("Thanks for testing Match-Up! This survey checks whether each part of the app works the way you expect, with the most questions on matchmaking. It takes about 10 minutes. If you didn't try a feature, pick \"Didn't try\". Honest answers about what confused or annoyed you help the most.")
    .setCollectEmail(false)
    .setProgressBar(true)
    .setConfirmationMessage("Thank you! Your answers help us fix Match-Up before launch.");

  function opt(item, help, req) { if (help) item.setHelpText(help); if (req) item.setRequired(true); return item; }

  // ---- Section 1: About you and your phone
  form.addSectionHeaderItem().setTitle("About you and your phone");
  opt(form.addTextItem().setTitle("Your Match-Up username"), "Optional. Lets us match your answers with feedback you sent in the app.", false);
  opt(form.addMultipleChoiceItem().setTitle("Which phone did you test on?").setChoiceValues(["Android", "iPhone"]), "", true);
  opt(form.addTextItem().setTitle("Phone model and OS version"), "For example: Samsung A54, Android 14", true);
  opt(form.addMultipleChoiceItem().setTitle("How did you install Match-Up?").setChoiceValues(["Android install file (APK)", "Expo Go on iPhone", "Expo Go on Android", "Not sure"]), "The app version is shown in Settings, for example v1.0.2.", true);
  opt(form.addListItem().setTitle("Your current MLBB rank").setChoiceValues(["Warrior", "Elite", "Master", "Grandmaster", "Epic", "Legend", "Mythic", "Mythical Honor", "Mythical Glory", "Mythical Immortal"]), "", true);
  opt(form.addMultipleChoiceItem().setTitle("Your main role").setChoiceValues(["Jungler", "Midlaner", "Explaner", "Goldlaner", "Roamer"]), "", true);
  opt(form.addMultipleChoiceItem().setTitle("How often do you play ranked MLBB?").setChoiceValues(["Every day", "A few times a week", "A few times a month", "Rarely"]), "", true);
  opt(form.addMultipleChoiceItem().setTitle("How do you usually find teammates for ranked today?").setChoiceValues(["Friends I already know", "Discord or Facebook groups", "In-game solo queue", "Other apps", "I don't look for teammates"]).showOtherOption(true), "", false);

  // ---- Section 2: Getting started
  var page2 = form.addPageBreakItem().setTitle("Getting started").setHelpText("Welcome screen, sign up and log in.");
  opt(form.addGridItem().setTitle("Rate these statements about getting started").setRows(["The welcome screen made it clear what Match-Up is for", "Signing up with a username, email and password was easy", "Logging in worked the first time", "\"Forgot password\" sent me a reset email that worked", "I understood what to do first after logging in"]).setColumns(LIKERT), "", true);

  // ---- Section 3: Matchmaking
  var page3 = form.addPageBreakItem().setTitle("Matchmaking").setHelpText("Play > Matchmaking: post a lobby, join a lobby and play together. This is the main part of the app.");
  opt(form.addCheckboxItem().setTitle("What did you do in Matchmaking?").setChoiceValues(["Posted a lobby", "Edited my lobby", "Deleted my lobby", "Joined someone else's lobby", "Left a lobby", "Removed a player from my lobby", "Used the \"Lobbies that need\" role filter", "Pressed Enter Game to open the MLBB room link", "I didn't use Matchmaking"]), "", true);
  opt(form.addGridItem().setTitle("Posting a lobby").setRows(["Picking the roles I need was easy", "Picking up to 3 ranks was easy", "I understood why some ranks were greyed out", "The rank rules match how MLBB ranked queues work", "The warning about the 10-games-a-day limit was clear", "Adding an MLBB room link and a note was easy", "Editing or deleting my lobby worked"]).setColumns(LIKERT), "", true);
  opt(form.addGridItem().setTitle("Finding and joining a lobby").setRows(["The lobbies shown to me fit my rank", "The lobbies shown to me needed my role", "The lobby card showed what I needed: host, ranks, roles needed and open slots", "When I couldn't join, the button told me why (full, role taken or role not needed)", "Joining a lobby worked on the first try", "The lobby list updated by itself when players joined or left", "When someone joined my lobby, I got an alert", "Enter Game opened the MLBB room correctly"]).setColumns(LIKERT), "", true);
  opt(form.addScaleItem().setTitle("How good were the matches overall?").setBounds(1, 5).setLabels("Very poor", "Very good"), "Think about whether the lobbies and players suited your rank, role and play time.", false);
  opt(form.addScaleItem().setTitle("How fair did the rank rules feel?").setBounds(1, 5).setLabels("Very unfair", "Very fair"), "For example, who you could and couldn't queue with.", false);
  opt(form.addMultipleChoiceItem().setTitle("How long did it take to find a lobby you could join, or to fill your own?").setChoiceValues(["Under 2 minutes", "2 to 5 minutes", "5 to 15 minutes", "More than 15 minutes", "I never found or filled one", "Didn't try"]), "", true);
  opt(form.addMultipleChoiceItem().setTitle("Did you end up playing an MLBB match with players you met through Match-Up?").setChoiceValues(["Yes", "No, the lobby didn't fill", "No, players left or didn't show up", "No, for another reason", "Didn't try"]), "", true);
  opt(form.addMultipleChoiceItem().setTitle("Lobbies disappear 2 hours after they're posted. Is that").setChoiceValues(["Too short", "About right", "Too long", "Not sure"]), "", true);
  opt(form.addCheckboxItem().setTitle("Which of these would make matchmaking better?").setChoiceValues(["Rating teammates after a game", "Reporting a toxic or no-show player", "Chat inside the lobby", "Filtering by play time or server", "Showing win rate or ML ID badge on lobby cards", "Notifications for new lobbies that need my role"]).showOtherOption(true), "", false);
  opt(form.addParagraphTextItem().setTitle("Did anything go wrong in Matchmaking? What happened?"), "", false);

  // ---- Section 4: Profile and ML ID verification
  var page4 = form.addPageBreakItem().setTitle("Profile and ML ID verification").setHelpText("Edit profile, ML rank and role, screenshot check, owner check and statistics.");
  opt(form.addGridItem().setTitle("Rate these statements about your profile").setRows(["Setting my display name, role, current rank and highest rank was easy", "Changing my profile photo worked", "The ML ID screenshot check accepted my real screenshot", "The screenshot check finished without a long wait", "I understood the owner check (sending a code from inside MLBB)", "The badges (Screenshot checked, Owner verified) were clear", "Uploading my statistics screenshots showed the right numbers", "Other players' profiles showed what I wanted to know about them"]).setColumns(LIKERT), "", true);
  opt(form.addScaleItem().setTitle("How much do you trust that a verified player really owns that ML account?").setBounds(1, 5).setLabels("Not at all", "Completely"), "", true);

  // ---- Section 5: Squads, scrims and tournaments
  var page5 = form.addPageBreakItem().setTitle("Squads, scrims and tournaments");
  opt(form.addGridItem().setTitle("Squads").setRows(["Creating a squad was easy", "Sending a join request to a squad was easy", "As leader, accepting or declining requests worked", "Leaving a squad worked", "Browsing player squads and pro teams by tier was useful"]).setColumns(LIKERT), "", true);
  opt(form.addGridItem().setTitle("Scrims and tournaments").setRows(["Creating a scrim post for my squad was easy", "Requesting, accepting or cancelling a scrim worked", "Finding a tournament and its details was easy", "Registering my team for a tournament worked", "Withdrawing my team from a tournament worked"]).setColumns(LIKERT), "", true);

  // ---- Section 6: Home, posts, news and alerts
  var page6 = form.addPageBreakItem().setTitle("Home, posts, news and alerts");
  opt(form.addGridItem().setTitle("Rate these statements").setRows(["The Home activity feed showed interesting posts", "Creating a post with a caption and image was easy", "Commenting on, editing or deleting a post worked", "The MLBB news was fresh and relevant", "The meta heroes list was useful", "Alerts (the bell) told me about things I cared about", "Tapping an alert opened the right page", "Sending feedback from inside the app was easy"]).setColumns(LIKERT), "", true);

  // ---- Section 7: Organisation accounts
  var page7 = form.addPageBreakItem().setTitle("Organisation accounts");
  var orgQuestion = opt(form.addMultipleChoiceItem().setTitle("Did you test Match-Up with an organisation (team) account?"), "", true);

  // ---- Section 8: Organisation account details
  var page8 = form.addPageBreakItem().setTitle("Organisation account details").setHelpText("Only for testers who used an organisation account.");
  opt(form.addGridItem().setTitle("Rate these statements about the organisation account").setRows(["Registering my team was easy", "I understood that my organisation stays pending until it's approved", "Logging in with the organisation account worked", "Editing the team name, logo, roster and stats was easy", "Creating and managing a tournament (accepting, removing teams, closing registration) worked"]).setColumns(LIKERT), "", true);

  // ---- Section 9: Overall experience
  var page9 = form.addPageBreakItem().setTitle("Overall experience");
  opt(form.addGridItem().setTitle("Rate these statements about the whole app").setRows(["Moving around the app with the bottom bar was easy", "I always knew where I was and how to go back", "The look of the app suits an MLBB community app", "Text was easy to read in both light and dark mode", "Screens loaded quickly", "The app didn't crash or freeze"]).setColumns(LIKERT), "", true);
  opt(form.addMultipleChoiceItem().setTitle("Did the app crash, freeze or show an error?").setChoiceValues(["Never", "Once", "A few times", "Often"]), "", true);
  opt(form.addParagraphTextItem().setTitle("If something broke, what were you doing when it happened?"), "", false);
  opt(form.addScaleItem().setTitle("How easy was Match-Up to use overall?").setBounds(1, 5).setLabels("Very hard", "Very easy"), "", true);
  opt(form.addScaleItem().setTitle("How satisfied are you with Match-Up overall?").setBounds(1, 5).setLabels("Very unsatisfied", "Very satisfied"), "", true);
  opt(form.addScaleItem().setTitle("How likely are you to recommend Match-Up to a friend who plays MLBB?").setBounds(0, 10).setLabels("Not at all likely", "Extremely likely"), "", true);
  opt(form.addMultipleChoiceItem().setTitle("Would you use Match-Up to find teammates after launch?").setChoiceValues(["Yes", "Maybe", "No"]), "", true);
  opt(form.addParagraphTextItem().setTitle("What did you like most?"), "", false);
  opt(form.addParagraphTextItem().setTitle("What confused or annoyed you the most?"), "", true);
  opt(form.addParagraphTextItem().setTitle("What would you add or change?"), "", false);

  // Testers who did not use an organisation account skip the organisation questions.
  orgQuestion.setChoices([
    orgQuestion.createChoice("Yes", page8),
    orgQuestion.createChoice("No", page9)
  ]);

  Logger.log('Edit the form: ' + form.getEditUrl());
  Logger.log('Send to testers: ' + form.getPublishedUrl());
}
