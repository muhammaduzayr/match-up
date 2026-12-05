/**
 * Creates the Match-Up tester survey as a Google Form in your Google Drive.
 * Use: script.google.com → New project → paste this → Run → allow access.
 * The links to edit and share the form appear under "Execution log".
 */
function createMatchUpSurvey() {
  const form = FormApp.create('Match-Up Tester Survey');
  form
    .setDescription(
      'Thanks for testing Match-Up! This takes about 5 minutes. ' +
        'Answer honestly: what confused or annoyed you is the most useful part.'
    )
    .setCollectEmail(false)
    .setProgressBar(true)
    .setConfirmationMessage('Thank you! Your answers help us fix Match-Up before launch.');

  form
    .addTextItem()
    .setTitle('Your Match-Up username')
    .setHelpText('So we can match your answers with feedback you sent in the app. Optional.');

  form
    .addMultipleChoiceItem()
    .setTitle('Which phone did you test on?')
    .setChoiceValues(['Android', 'iPhone'])
    .setRequired(true);

  form
    .addCheckboxItem()
    .setTitle('Which parts did you try?')
    .setChoiceValues([
      'Sign up and profile',
      'ML ID screenshot check',
      'Activity feed and comments',
      'Squads',
      'Matchmaking lobbies',
      'Scrims',
      'Tournaments',
      'MLBB News and meta heroes',
      'Organisation account',
    ]);

  const scale = (title, low, high) =>
    form.addScaleItem().setTitle(title).setBounds(1, 5).setLabels(low, high).setRequired(true);

  form.addPageBreakItem().setTitle('Your ratings');
  scale('How easy was the app to use?', 'Very hard', 'Very easy');
  scale('How fast did it feel?', 'Very slow', 'Very fast');
  scale('How much do you like the look?', 'Not at all', 'A lot');
  scale('How much do you trust the ML ID verification?', 'Not at all', 'Completely');

  form.addPageBreakItem().setTitle('Your thoughts');
  form
    .addParagraphTextItem()
    .setTitle('What confused you the most?')
    .setRequired(true);
  form.addParagraphTextItem().setTitle('What would you add or change?');
  form
    .addMultipleChoiceItem()
    .setTitle('Would you use Match-Up to find teammates?')
    .setChoiceValues(['Yes', 'Maybe', 'No'])
    .setRequired(true);
  form.addParagraphTextItem().setTitle('Why?');

  Logger.log('Edit the form: ' + form.getEditUrl());
  Logger.log('Send to testers: ' + form.getPublishedUrl());
}
