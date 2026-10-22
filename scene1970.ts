function scene1970() {

  // Painting info
  // Note: scene requirement: 10 tiles at the front to assembly; exiting from particular gate
  const paintings = {
    introWriting: {
      x: 4 * tileW,
      y: 16 * tileH
    },
    introBook: {
      x: 5 * tileW,
      y: 16 * tileH
    }
  };

  // Consider rearrange dialog variables like this
  const dialogs = {
    writing: new Dialoger.DialogText(
      ["在这个年代，", "我们自己在学校里编写剧本，", "然后向村民们演出。"],
      [1300, 2200, 2100],
      [1900, 2900, 2600],
      [ColorPalette.Black, ColorPalette.Black, ColorPalette.Black]
    )
  };

  Customized.school.result.outputTo(0, 0);  // Set the background
  introSprite.setPosition(paintings.introWriting.x, paintings.introWriting.y);
  introSpeaker.dialog = dialogs.writing;

  // TODO: Outside, some are training. Let paraders go again

  const bookIndication = sprites.create(Customized.book.result);
  bookIndication.setPosition(paintings.introBook.x, paintings.introBook.y);

  deferredCleans.push(new EventLoader(() => {
    sprites.destroy(bookIndication);
  }));
}
