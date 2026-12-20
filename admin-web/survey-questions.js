// admin-web/survey-questions.js
// The tester survey's questions, for the Survey page's analysis and its CSV download.
// Keep in step with utils/uatSurvey.ts in the app (same sections, ids, titles, choices and grid rows).
export const SURVEY_SECTIONS = [
  {
    "title": "About you and your phone",
    "items": [
      {
        "id": "q03",
        "type": "text",
        "title": "Your phone model"
      },
      {
        "id": "q05",
        "type": "single",
        "title": "Your current MLBB rank",
        "choices": [
          "Warrior",
          "Elite",
          "Master",
          "Grandmaster",
          "Epic",
          "Legend",
          "Mythic",
          "Mythical Honor",
          "Mythical Glory",
          "Mythical Immortal"
        ]
      },
      {
        "id": "q06",
        "type": "single",
        "title": "Your main role",
        "choices": [
          "Jungler",
          "Midlaner",
          "Explaner",
          "Goldlaner",
          "Roamer"
        ]
      },
      {
        "id": "q07",
        "type": "single",
        "title": "How often do you play ranked MLBB?",
        "choices": [
          "Every day",
          "A few times a week",
          "A few times a month",
          "Rarely"
        ]
      },
      {
        "id": "q08",
        "type": "single",
        "title": "How do you usually find teammates for ranked today?",
        "choices": [
          "Friends I already know",
          "Discord or Facebook groups",
          "In-game solo queue",
          "Other apps",
          "I don't look for teammates"
        ],
        "other": true
      }
    ]
  },
  {
    "title": "Getting started",
    "items": [
      {
        "id": "q09",
        "type": "grid",
        "title": "Rate these statements about getting started",
        "rows": [
          "The welcome screen made it clear what Match-Up is for",
          "Signing up with a username, email and password was easy",
          "Logging in worked the first time",
          "\"Forgot password\" sent me a reset email that worked",
          "I understood what to do first after logging in"
        ]
      }
    ]
  },
  {
    "title": "Matchmaking",
    "items": [
      {
        "id": "q10",
        "type": "multi",
        "title": "What did you do in Matchmaking?",
        "choices": [
          "Posted a lobby",
          "Edited my lobby",
          "Deleted my lobby",
          "Joined someone else's lobby",
          "Left a lobby",
          "Removed a player from my lobby",
          "Used the \"Lobbies that need\" role filter",
          "Pressed Enter Game to open the MLBB room link",
          "I didn't use Matchmaking"
        ]
      },
      {
        "id": "q11",
        "type": "grid",
        "title": "Posting a lobby",
        "rows": [
          "Picking the roles I need was easy",
          "Picking up to 3 ranks was easy",
          "I understood why some ranks were greyed out",
          "The rank rules match how MLBB ranked queues work",
          "The warning about the 10-games-a-day limit was clear",
          "Adding an MLBB room link and a note was easy",
          "Editing or deleting my lobby worked"
        ]
      },
      {
        "id": "q12",
        "type": "grid",
        "title": "Finding and joining a lobby",
        "rows": [
          "The lobbies shown to me fit my rank",
          "The lobbies shown to me needed my role",
          "The lobby card showed what I needed: host, ranks, roles needed and open slots",
          "When I couldn't join, the button told me why (full, role taken or role not needed)",
          "Joining a lobby worked on the first try",
          "The lobby list updated by itself when players joined or left",
          "When someone joined my lobby, I got an alert",
          "Enter Game opened the MLBB room correctly"
        ]
      },
      {
        "id": "q13",
        "type": "scale",
        "title": "How good were the matches overall?",
        "min": 1,
        "max": 5,
        "low": "Very poor",
        "high": "Very good"
      },
      {
        "id": "q14",
        "type": "scale",
        "title": "How fair did the rank rules feel?",
        "min": 1,
        "max": 5,
        "low": "Very unfair",
        "high": "Very fair"
      },
      {
        "id": "q15",
        "type": "single",
        "title": "How long did it take to find a lobby you could join, or to fill your own?",
        "choices": [
          "Under 2 minutes",
          "2 to 5 minutes",
          "5 to 15 minutes",
          "More than 15 minutes",
          "I never found or filled one",
          "Didn't try"
        ]
      },
      {
        "id": "q16",
        "type": "single",
        "title": "Did you end up playing an MLBB match with players you met through Match-Up?",
        "choices": [
          "Yes",
          "No, the lobby didn't fill",
          "No, players left or didn't show up",
          "No, for another reason",
          "Didn't try"
        ]
      },
      {
        "id": "q17",
        "type": "single",
        "title": "Lobbies disappear 2 hours after they're posted. Is that",
        "choices": [
          "Too short",
          "About right",
          "Too long",
          "Not sure"
        ]
      },
      {
        "id": "q18",
        "type": "multi",
        "title": "Which of these would make matchmaking better?",
        "choices": [
          "Rating teammates after a game",
          "Reporting a toxic or no-show player",
          "Chat inside the lobby",
          "Filtering by play time or server",
          "Showing win rate or ML ID badge on lobby cards",
          "Notifications for new lobbies that need my role"
        ],
        "other": true
      },
      {
        "id": "q19",
        "type": "paragraph",
        "title": "Did anything go wrong in Matchmaking? What happened?"
      }
    ]
  },
  {
    "title": "Profile and ML ID verification",
    "items": [
      {
        "id": "q20",
        "type": "grid",
        "title": "Rate these statements about your profile",
        "rows": [
          "Setting my display name, role, current rank and highest rank was easy",
          "Changing my profile photo worked",
          "The ML ID screenshot check accepted my real screenshot",
          "The screenshot check finished without a long wait",
          "I understood the owner check (sending a code from inside MLBB)",
          "The badges (Screenshot checked, Owner verified) were clear",
          "Uploading my statistics screenshots showed the right numbers",
          "Other players' profiles showed what I wanted to know about them"
        ]
      },
      {
        "id": "q21",
        "type": "scale",
        "title": "How much do you trust that a verified player really owns that ML account?",
        "min": 1,
        "max": 5,
        "low": "Not at all",
        "high": "Completely"
      }
    ]
  },
  {
    "title": "Squads, scrims and tournaments",
    "items": [
      {
        "id": "q22",
        "type": "grid",
        "title": "Squads",
        "rows": [
          "Creating a squad was easy",
          "Sending a join request to a squad was easy",
          "As leader, accepting or declining requests worked",
          "Leaving a squad worked",
          "Browsing player squads and pro teams by tier was useful"
        ]
      },
      {
        "id": "q23",
        "type": "grid",
        "title": "Scrims and tournaments",
        "rows": [
          "Creating a scrim post for my squad was easy",
          "Requesting, accepting or cancelling a scrim worked",
          "Finding a tournament and its details was easy",
          "Registering my team for a tournament worked",
          "Withdrawing my team from a tournament worked"
        ]
      }
    ]
  },
  {
    "title": "Home, posts, news and alerts",
    "items": [
      {
        "id": "q24",
        "type": "grid",
        "title": "Rate these statements",
        "rows": [
          "The Home activity feed showed interesting posts",
          "Creating a post with a caption and image was easy",
          "Commenting on, editing or deleting a post worked",
          "The MLBB news was fresh and relevant",
          "The meta heroes list was useful",
          "Alerts (the bell) told me about things I cared about",
          "Tapping an alert opened the right page",
          "Sending feedback from inside the app was easy"
        ]
      }
    ]
  },
  {
    "title": "Organisation accounts",
    "items": [
      {
        "id": "q25",
        "type": "single",
        "title": "Did you test Match-Up with an organisation (team) account?",
        "choices": [
          "Yes",
          "No"
        ]
      }
    ]
  },
  {
    "title": "Organisation account details",
    "items": [
      {
        "id": "q26",
        "type": "grid",
        "title": "Rate these statements about the organisation account",
        "rows": [
          "Registering my team was easy",
          "I understood that my organisation stays pending until it's approved",
          "Logging in with the organisation account worked",
          "Editing the team name, logo, roster and stats was easy",
          "Creating and managing a tournament (accepting, removing teams, closing registration) worked"
        ]
      }
    ]
  },
  {
    "title": "Overall experience",
    "items": [
      {
        "id": "q27",
        "type": "grid",
        "title": "Rate these statements about the whole app",
        "rows": [
          "Moving around the app with the bottom bar was easy",
          "I always knew where I was and how to go back",
          "The look of the app suits an MLBB community app",
          "Text was easy to read in both light and dark mode",
          "Screens loaded quickly",
          "The app didn't crash or freeze"
        ]
      },
      {
        "id": "q28",
        "type": "single",
        "title": "Did the app crash, freeze or show an error?",
        "choices": [
          "Never",
          "Once",
          "A few times",
          "Often"
        ]
      },
      {
        "id": "q29",
        "type": "paragraph",
        "title": "If something broke, what were you doing when it happened?"
      },
      {
        "id": "q30",
        "type": "scale",
        "title": "How easy was Match-Up to use overall?",
        "min": 1,
        "max": 5,
        "low": "Very hard",
        "high": "Very easy"
      },
      {
        "id": "q31",
        "type": "scale",
        "title": "How satisfied are you with Match-Up overall?",
        "min": 1,
        "max": 5,
        "low": "Very unsatisfied",
        "high": "Very satisfied"
      },
      {
        "id": "q32",
        "type": "scale",
        "title": "How likely are you to recommend Match-Up to a friend who plays MLBB?",
        "min": 0,
        "max": 10,
        "low": "Not at all likely",
        "high": "Extremely likely"
      },
      {
        "id": "q33",
        "type": "single",
        "title": "Would you use Match-Up to find teammates after launch?",
        "choices": [
          "Yes",
          "Maybe",
          "No"
        ]
      },
      {
        "id": "q34",
        "type": "paragraph",
        "title": "What did you like most?"
      },
      {
        "id": "q35",
        "type": "paragraph",
        "title": "What confused or annoyed you the most?"
      },
      {
        "id": "q36",
        "type": "paragraph",
        "title": "What would you add or change?"
      }
    ]
  }
];

export const SURVEY_QUESTIONS = SURVEY_SECTIONS.flatMap((s) => s.items);
