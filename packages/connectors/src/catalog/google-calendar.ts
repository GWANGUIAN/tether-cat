import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolInput, ToolRule } from './types.js';
import { t } from '../messages/index.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });

/** 참석자가 있으면 초대 메일이 나갑니다. */
const invites = (input: ToolInput) =>
  Object.entries(input).some(
    ([key, value]) =>
      /attendee|guest|notif|sendupdates/i.test(key) &&
      value !== undefined &&
      value !== null &&
      value !== false &&
      !(Array.isArray(value) && value.length === 0),
  );

export const googleCalendar: CatalogEntry = {
  id: 'google-calendar',
  name: 'Google Calendar',
  category: t('google-calendar.schedule'),
  description: t('google-calendar.looks-up-events-and-creates'),
  recommended: true,
  methods: googleMethods('calendar', [
    'calendar.calendarlist.readonly',
    'calendar.events.freebusy',
    'calendar.events.readonly',
    'calendar.events',
  ]),
  abilities: {
    read: [t('google-calendar.find-and-view-events'), t('google-calendar.find-free-time')],
    ask: [
      t('google-calendar.create-and-edit-events'),
      t('google-calendar.respond-to-invitations'),
      t('google-calendar.delete-events'),
    ],
  },
  tools: {
    list_events: read(t('google-calendar.looking-at-events-in-calendar')),
    search_events: read(t('google-calendar.searching-events-in-calendar')),
    get_event: read(t('google-calendar.reading-event-in-calendar')),
    list_calendars: read(t('google-calendar.looking-at-calendar-list')),
    suggest_time: read(t('google-calendar.looking-for-free-time')),
    create_event: {
      label: t('google-calendar.creating-event-in-calendar'),
      title: t('google-calendar.create-event'),
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    update_event: {
      label: t('google-calendar.editing-event-in-calendar'),
      title: t('google-calendar.edit-event-guests-may'),
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    respond_to_event: {
      label: t('google-calendar.responding-to-invitation-in-calendar'),
      title: t('google-calendar.respond-to-invitation'),
      risk: 'send',
    },
    delete_event: {
      label: t('google-calendar.deleting-event-in-calendar'),
      title: t('google-calendar.delete-event-guests-may'),
      risk: 'delete',
    },
  },
  fields: {
    summary: t('google-calendar.title'),
    description: t('google-calendar.description'),
    location: t('google-calendar.location'),
    startTime: t('google-calendar.starts'),
    endTime: t('google-calendar.ends'),
    attendees: t('google-calendar.guests'),
    attendeeEmails: t('google-calendar.guests'),
    addedAttendees: t('google-calendar.guests-to-add'),
    addedAttendeeEmails: t('google-calendar.guests-to-add'),
    removedAttendeeEmails: t('google-calendar.guests-to-remove'),
    notificationLevel: t('google-calendar.notify-guests'),
    allDay: t('google-calendar.all-day'),
    timeZone: t('google-calendar.time-zone'),
    recurrenceData: t('google-calendar.repeat'),
    visibility: t('google-calendar.visibility'),
    addGoogleMeetUrl: t('google-calendar.create-meet-link'),
    responseStatus: t('google-calendar.my-response'),
    responseComment: t('google-calendar.note'),
    calendarId: t('google-calendar.calendar'),
    eventId: t('google-calendar.event-id'),
  },
  bodyFields: ['description'],
  help: googleHelp('Google Calendar'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
