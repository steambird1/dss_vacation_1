/*
These are TODO placeholders!
*/

namespace Customized {

  /*
  请生成一个村庄，天气下雪（**不需要绘制落下的雪花，只需要绘制堆积的雪花**）。
  在画面中间不要绘制房屋，而是绘制一个 4 tiles * 3 tiles 的舞台。

  为节省 tiles，房屋或其它元素可以相似或相同，并请**尽量适当将图上元素的坐标对齐到 16 的整数倍**；
  单个房屋大小不要超过 2 tiles * 2 tiles。
  */
  // This is generated on other machine (code to be merged later)
  // Also TODO: some places can't be crossed - set walls.
  export namespace village {
    const result = new CombinedTiles([], 0, 0);
    export const tilemap = result.outputTilemap();
  }

  /*
  请生成一个村庄，**身后**是一所学校的建筑（仅表现屋顶），面前是一个村庄，天气下雪（**不需要绘制落下的雪花，只需要绘制堆积的雪花**），包含一定数量的房屋。

  为节省 tiles，房屋或其它元素可以相似或相同，并请**尽量适当将图上元素的坐标对齐到 16 的整数倍**；
  单个房屋大小不要超过 2 tiles * 2 tiles。
  */
  export namespace villageWithSchool {
    // Note: need manually-configured walls
    const result = new CombinedTiles([], 0, 0);
    export const tilemap = result.outputTilemap();
  }
}
