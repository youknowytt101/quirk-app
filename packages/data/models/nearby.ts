import type { ProfileConnection } from './profile';

/** 附近的一个人（2026-12-06，服务端 users/nearby.ts）：只有距离档，没有坐标 */
export type NearbyPerson = {
  user: ProfileConnection;
  /** 距离档上限（米）：1000 / 2000 / 5000 / 10000 / 20000 / 50000，显示成「x 公里以内」 */
  distanceWithin: number;
};

export type NearbyPeople = {
  /** 自己开着附近的人（24 小时内上报过位置）；false 时 people 为空 */
  enabled: boolean;
  people: NearbyPerson[];
};
