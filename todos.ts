/*
These are TODO placeholders!
*/

namespace Customized {

  /*
  请生成一本书的图像（16 * 16 像素）。
  */
  export namespace book {
    export const result = img`.`;
  }

  /*
  请生成一个村庄，天气下雪（**不需要绘制落下的雪花，只需要绘制堆积的雪花**）。
  在画面中间不要绘制房屋，而是绘制一个 4 tiles * 3 tiles 的舞台。

  为节省 tiles，房屋或其它元素可以相似或相同，并请**尽量适当将图上元素的坐标对齐到 16 的整数倍**；
  单个房屋大小不要超过 2 tiles * 2 tiles。
  */
  export namespace village {
    export const result = new CombinedTiles([], 0, 0);
  }

  /*
  生成一片山脉（部分山顶有积雪），底部（大概保留 3 tiles 的空间）有一条土路。时间为傍晚，需要通过天空体现。
  **不需要绘制星空**。

  大小 10 tiles * 8 tiles。为节省 tiles，山峰可以做成相似或相同。
  */
  export namespace villagePath {
    export const result = new CombinedTiles([], 0, 0);
  }
}
