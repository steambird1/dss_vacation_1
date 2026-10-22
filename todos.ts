/*
These are TODO placeholders!
*/

namespace Customized {
  /*
  Expect a school classroom (prompt written)

  Modification needed: 教室上方增加一扇门。
  */
  export namespace school {
    export const result = new CombinedTiles([], 0, 0);
  }

  /*
  请生成一本书的图像（16 * 16 像素）。
  */
  export namespace book {
    export const result = img`.`;
  }

  /*
  请生成一个东北风格的村庄，天气下雪（**不需要绘制落下的雪花，只需要绘制堆积的雪花**）。
  在画面中间不要绘制房屋，而是绘制一个 4 tiles * 3 tiles 的舞台。

  大小 10 tiles * 8 tiles。为节省 tiles，房屋可以相似或相同；单个房屋大小不要超过 2 tiles * 2 tiles。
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
