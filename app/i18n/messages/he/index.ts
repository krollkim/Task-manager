import type en from '../en';
import common from './common';
import shell from './shell';
import auth from './auth';
import account from './account';
import people from './people';
import notifications from './notifications';
import dashboard from './dashboard';
import tasks from './tasks';
import calendar from './calendar';
import palette from './palette';
import chat from './chat';
import spaces from './spaces';
import meetings from './meetings';
import charts from './charts';
import projects from './projects';
import editor from './editor';
import whiteboard from './whiteboard';
import server from './server';
import email from './email';

// Typed as the English dictionary: an area missing here fails tsc
const he: typeof en = {
  common,
  shell,
  auth,
  account,
  people,
  notifications,
  dashboard,
  tasks,
  calendar,
  palette,
  chat,
  spaces,
  meetings,
  charts,
  projects,
  editor,
  whiteboard,
  server,
  email,
};

export default he;
