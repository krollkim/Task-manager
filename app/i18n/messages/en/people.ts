// Someone's profile (/u/<id>): friendship states and actions, shared teams. English is the source:
// ../he/people.ts is typed against it.
const people = {
  profile: {
    loading: 'Loading profile',
    notFoundTitle: 'Profile not found',
    notFoundMessage: 'This profile doesn’t exist, or it isn’t shared with you.',
    backToDashboard: 'Back to dashboard',
    loadFailedTitle: 'Couldn’t load the profile',
    loadFailed: 'Could not load the profile',
    onlineNow: 'Online now',
    /** The avatar's accessible name while the person is online */
    online: (name: string) => `${name}, online`,
    memberSince: (date: string) => `Member since ${date}`,
    you: '(you)',
    noBio: 'No bio yet — add one in Settings.',
    editProfile: 'Edit profile',
    message: 'Message',
  },
  teams: {
    yours: 'Your teams',
    shared: 'Shared teams',
    noneSelf: 'You’re not in a team yet — invite someone from the Team panel on your dashboard.',
    noneShared: 'You don’t share a team.',
    /** Your own team, never renamed */
    yourTeam: 'Your team',
    /** The one workspace everybody shared before per-user teams */
    sharedWorkspace: 'Shared workspace',
  },
  friendship: {
    add: 'Add friend',
    sending: 'Sending…',
    requestSent: 'Request sent',
    cancelRequest: 'Cancel request',
    cancelling: 'Cancelling…',
    accept: 'Accept request',
    accepting: 'Accepting…',
    decline: 'Decline',
    declining: 'Declining…',
    friends: 'Friends',
    unfriend: 'Unfriend',
    removing: 'Removing…',
    confirmTitle: (name: string) => `Unfriend ${name}?`,
    confirmMessage: 'You can send a new friend request later.',
    nowFriends: (name: string) => `You and ${name} are now friends`,
    requestSentTo: (name: string) => `Friend request sent to ${name}`,
    requestCancelled: 'Friend request cancelled',
    declined: (name: string) => `Declined ${name}’s request`,
    unfriended: (name: string) => `You unfriended ${name}`,
    sendFailed: 'Could not send the request',
    acceptFailed: 'Could not accept the request',
    declineFailed: 'Could not decline the request',
    updateFailed: 'Could not update the friendship',
  },
  /** components/people/time.ts: the start of the short relative times ("5m ago", then Intl) */
  justNow: 'just now',
};

export type PeopleMessages = typeof people;
export default people;
