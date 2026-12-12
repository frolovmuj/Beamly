import { UsersModule } from './users.module';

describe('UsersModule', () => {
  it('registers no HTTP controllers', () => {
    expect(Reflect.getMetadata('controllers', UsersModule) ?? []).toHaveLength(
      0,
    );
  });
});
