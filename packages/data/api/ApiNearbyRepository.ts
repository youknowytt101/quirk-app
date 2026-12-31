/**
 * 附近的人的 API 实现（本版 2026-12-06，服务端 modules/users/nearby.ts）。
 * 出错照常抛（页面显示错误 / 提示），不像通讯录同步那样吞掉。
 */
import type { NearbyPeople } from '../models/nearby';
import type { NearbyRepository } from '../repositories/NearbyRepository';
import { ClearNearbyLocationDocument, NearbyPeopleDocument, UpdateNearbyLocationDocument } from './documents';
import { gql } from './graphqlClient';
import { mapConnection, type PublicUserDto } from './mappers';

type NearbyPeopleData = {
  nearbyPeople?: { enabled?: boolean | null; people?: { distanceWithin: number; user: PublicUserDto }[] | null } | null;
};

export class ApiNearbyRepository implements NearbyRepository {
  async list(viewerId: string): Promise<NearbyPeople> {
    const data = await gql<NearbyPeopleData>(NearbyPeopleDocument, { viewerId });
    const r = data?.nearbyPeople;
    return {
      enabled: r?.enabled === true,
      people: (r?.people ?? []).map((p) => ({ user: mapConnection(p.user), distanceWithin: p.distanceWithin })),
    };
  }

  async updateLocation(latitude: number, longitude: number): Promise<void> {
    await gql(UpdateNearbyLocationDocument, { input: { latitude, longitude } });
  }

  async clear(): Promise<void> {
    await gql(ClearNearbyLocationDocument, {});
  }
}
