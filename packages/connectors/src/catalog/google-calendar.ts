import { tr } from '@tethercat/protocol';
import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolInput, ToolRule } from './types.js';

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
  category: tr('일정', 'Calendar'),
  description: tr(
    '일정을 찾아보고, 새 일정을 만들고 고칩니다.',
    'Looks up events, and creates and edits them.',
  ),
  recommended: true,
  methods: googleMethods('calendar', [
    'calendar.calendarlist.readonly',
    'calendar.events.freebusy',
    'calendar.events.readonly',
    'calendar.events',
  ]),
  abilities: {
    read: [tr('일정 찾기와 보기', 'Find and view events'), tr('빈 시간 찾기', 'Find free time')],
    ask: [
      tr('일정 만들기와 고치기', 'Create and edit events'),
      tr('초대에 답하기', 'Respond to invitations'),
      tr('일정 지우기', 'Delete events'),
    ],
  },
  tools: {
    list_events: read(tr('Calendar에서 일정을 보는 중', 'Looking at events in Calendar')),
    search_events: read(tr('Calendar에서 일정을 찾는 중', 'Searching events in Calendar')),
    get_event: read(tr('Calendar에서 일정을 읽는 중', 'Reading an event in Calendar')),
    list_calendars: read(tr('Calendar에서 캘린더 목록을 보는 중', 'Looking at the calendar list')),
    suggest_time: read(tr('Calendar에서 빈 시간을 찾는 중', 'Looking for free time in Calendar')),
    create_event: {
      label: tr('Calendar에 일정을 만드는 중', 'Creating an event in Calendar'),
      title: tr('일정 만들기', 'Create an event'),
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    update_event: {
      label: tr('Calendar의 일정을 고치는 중', 'Editing an event in Calendar'),
      title: tr(
        '일정 고치기 (참석자가 있으면 알림이 갈 수 있음)',
        'Edit an event (guests may be notified)',
      ),
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    respond_to_event: {
      label: tr('Calendar에서 초대에 답하는 중', 'Responding to an invitation in Calendar'),
      title: tr('초대에 답하기', 'Respond to an invitation'),
      risk: 'send',
    },
    delete_event: {
      label: tr('Calendar에서 일정을 지우는 중', 'Deleting an event in Calendar'),
      title: tr(
        '일정 지우기 (참석자가 있으면 알림이 갈 수 있음)',
        'Delete an event (guests may be notified)',
      ),
      risk: 'delete',
    },
  },
  fields: {
    summary: tr('제목', 'Title'),
    description: tr('설명', 'Description'),
    location: tr('장소', 'Location'),
    startTime: tr('시작', 'Starts'),
    endTime: tr('끝', 'Ends'),
    attendees: tr('참석자', 'Guests'),
    attendeeEmails: tr('참석자', 'Guests'),
    addedAttendees: tr('더할 참석자', 'Guests to add'),
    addedAttendeeEmails: tr('더할 참석자', 'Guests to add'),
    removedAttendeeEmails: tr('뺄 참석자', 'Guests to remove'),
    notificationLevel: tr('참석자 알림', 'Notify guests'),
    allDay: tr('하루 종일', 'All day'),
    timeZone: tr('시간대', 'Time zone'),
    recurrenceData: tr('반복', 'Repeat'),
    visibility: tr('공개 범위', 'Visibility'),
    addGoogleMeetUrl: tr('Meet 링크 만들기', 'Create a Meet link'),
    responseStatus: tr('내 답', 'My response'),
    responseComment: tr('덧붙이는 글', 'Note'),
    calendarId: tr('캘린더', 'Calendar'),
    eventId: tr('일정 번호', 'Event ID'),
  },
  bodyFields: ['description'],
  help: googleHelp('Google Calendar'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
