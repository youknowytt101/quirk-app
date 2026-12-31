/**
 * 开发者后台选文件（网页版）：临时建一个 <input type="file"> 点开浏览器的选择框。要在点按的回调里同步调用（浏览器只认用户手势里弹的选择框）。
 * 返回 object URL，上传时读成 Blob（@quirk/data/api/upload）。App 见 pickFiles.ts。
 */
export type PickedFile = { uri: string; name: string };

export const CAN_PICK_PACKAGE = true;

function pick(accept: string): Promise<PickedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      resolve(file ? { uri: URL.createObjectURL(file), name: file.name } : null);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

export const pickPackage = () => pick('.zip,.html,.htm,application/zip,text/html');
export const pickCover = () => pick('image/png,image/jpeg,image/webp');
