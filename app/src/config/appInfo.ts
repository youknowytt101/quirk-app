/**
 * 版本信息（设置页页脚）。版本号跟 app.json 的 expo.version 一致；
 * Build 号对应设计参考里的 Build (186)，本版还没有自己的构建号，先沿用同一个数字。
 */
import appJson from '../../app.json';

export const APP_VERSION: string = appJson.expo.version;
export const APP_BUILD_NUMBER = '186';
