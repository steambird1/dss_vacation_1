/*
These are TODO placeholders!
*/

namespace Customized {

  /*
  请生成一个东北风格的村庄，天气下雪（**不需要绘制落下的雪花，只需要绘制堆积的雪花**）。
  在画面中间不要绘制房屋，而是绘制一个 4 tiles * 3 tiles 的舞台。

  大小 10 tiles * 8 tiles。为节省 tiles，房屋可以相似或相同；单个房屋大小不要超过 2 tiles * 2 tiles。
  */
  // This is generated on other machine (code to be merged later)
  // Also TODO: some places can't be crossed - set walls.
  export namespace village {
    const result = new CombinedTiles([], 0, 0);
    export const tilemap = result.outputTilemap();
  }

  // Size: 10 * 8 tiles
  /*
  生成一片山脉（部分山顶有积雪），底部（大概保留 3 tiles 的空间）有一条土路。时间为白天，需要通过天空体现。

  为节省 tiles，山峰可以做成相似或相同，且尽可能保证表达相似内容的多个 tiles（整张图会被划分为若干 16*16 像素的 tile 网格）相同。
  */
  export namespace villagePath {
    const result = new CombinedTiles([], 0, 0);
    export const tilemap = result.outputTilemap();
  }
}
