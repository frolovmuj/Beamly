import { HomePage } from '@pages/home';

import type { Route } from './+types/Home';

export const meta: Route.MetaFunction = () => [{ title: 'Beamly' }];

export default function Home() {
  return <HomePage />;
}
