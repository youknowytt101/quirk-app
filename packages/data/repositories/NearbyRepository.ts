import type { NearbyPeople } from '../models/nearby';

/** 附近的人（本版 2026-12-06，聊天页「添加微信朋友」下面那一行进去） */
export interface NearbyRepository {
  /** 附近的人，近的在前（按服务端存的自己的位置算） */
  list(viewerId: string): Promise<NearbyPeople>;
  /** 上报自己的位置（= 打开，之后自己也会出现在别人的列表里） */
  updateLocation(latitude: number, longitude: number): Promise<void>;
  /** 清除位置并退出 */
  clear(): Promise<void>;
}
