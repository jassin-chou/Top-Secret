/**
 * 翻譯功能、翻譯外掛（例如 iOS 的網頁翻譯、沉浸式翻譯）會偷偷改掉畫面上的文字節點。
 * React 之後要更新那些字時找不到原本的節點，就會丟出錯誤：
 * 輕則文字重複、版面跑掉，重則整個畫面停住，要重新整理才會動。
 *
 * 這裡讓 removeChild / insertBefore 在「節點已經被別人搬走」時安靜跳過，
 * React 就能繼續更新畫面。（React 官方 issue #11538 社群常用的做法）
 */
export function guardDomAgainstExtensions(): void {
  if (typeof Node !== 'function' || !Node.prototype) return;
  const proto = Node.prototype as Node & { __phGuarded?: boolean };
  if (proto.__phGuarded) return;
  proto.__phGuarded = true;

  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      // 已經被外掛搬走了：當作刪除成功
      return child;
    }
    return removeChild.call(this, child) as T;
  };

  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) {
      // 參考位置被外掛搬走了：改成加在最後面
      return insertBefore.call(this, node, null) as T;
    }
    return insertBefore.call(this, node, ref) as T;
  };
}
