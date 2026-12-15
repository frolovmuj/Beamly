import { MeetingPage } from '@pages/meeting';

import type { Route } from './+types/Meeting';

export const meta: Route.MetaFunction = () => [{ title: 'Beamly | Room' }];

export default function Meeting() {
  return <MeetingPage />;
}
