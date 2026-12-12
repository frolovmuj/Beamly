import { isCommandForBot, parseTelegramCommand } from './telegram-command';

describe('parseTelegramCommand', () => {
  it('parses a bare command', () => {
    expect(parseTelegramCommand('/create')).toEqual({
      name: 'create',
      mention: null,
    });
  });

  it('parses a command addressed to a bot', () => {
    expect(parseTelegramCommand('/create@beamlyCall_bot')).toEqual({
      name: 'create',
      mention: 'beamlycall_bot',
    });
  });

  it('parses a command followed by arguments', () => {
    expect(parseTelegramCommand('/create now')).toEqual({
      name: 'create',
      mention: null,
    });
  });

  it('parses /start', () => {
    expect(parseTelegramCommand('/start')).toEqual({
      name: 'start',
      mention: null,
    });
  });

  it('is case-insensitive', () => {
    expect(parseTelegramCommand('/CREATE@BeamlyCall_Bot')).toEqual({
      name: 'create',
      mention: 'beamlycall_bot',
    });
  });

  it('parses an unknown command name as a command', () => {
    expect(parseTelegramCommand('/createfoo')).toEqual({
      name: 'createfoo',
      mention: null,
    });
  });

  it('returns null for plain text', () => {
    expect(parseTelegramCommand('hello there')).toBeNull();
  });

  it('returns null for a slash without a command name', () => {
    expect(parseTelegramCommand('/')).toBeNull();
  });
});

describe('isCommandForBot', () => {
  const command = (mention: string | null) => ({ name: 'create', mention });

  it('accepts a command without a mention', () => {
    expect(isCommandForBot(command(null), 'beamlycall_bot')).toBe(true);
  });

  it('accepts a command when the bot username is unknown', () => {
    expect(isCommandForBot(command('other_bot'), null)).toBe(true);
  });

  it('accepts a matching mention case-insensitively', () => {
    expect(isCommandForBot(command('beamlycall_bot'), 'BeamlyCall_Bot')).toBe(
      true,
    );
  });

  it('rejects a mention of another bot', () => {
    expect(isCommandForBot(command('other_bot'), 'beamlycall_bot')).toBe(false);
  });
});
