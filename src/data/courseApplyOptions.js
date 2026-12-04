/*
 * The course and training centre an applicant applies for, per country and academy, from the
 * "Digital Futures — Training schedules" sheet (December 2026). Each option becomes an
 * "Apply for <course> at <institution>" button on the country page, and the choice is saved with the
 * application as PREFERRED_COURSE. Locations come from each country page's "Where the training takes
 * place" text. Digital Entrepreneurship has one curriculum, so it keeps a single "Start my application".
 *
 * course: official course name. institution: who delivers it. place: where (or "Online …").
 * note: shown under the button when something about the option needs saying.
 */
export const COURSE_APPLY_OPTIONS = {
  Zambia: {
    PHYSICAL_ACADEMY: [
      { course: "Cisco Networking", institution: "University of Zambia", place: "Great East Road Campus, Lusaka" },
      { course: "Data Analytics", institution: "Zambia University College of Technology", place: "Northrise, Ndola" },
    ],
    VIRTUAL_ACADEMY: [
      { course: "Data Analytics", institution: "University of Zambia", place: "Online, with a monthly in-person day around Lusaka" },
      { course: "Digital Marketing", institution: "Zambia University College of Technology", place: "Online, with a monthly in-person day on the Copperbelt" },
    ],
  },
  Ghana: {
    PHYSICAL_ACADEMY: [
      { course: "IT Support & Networking", institution: "University of Ghana", place: "Legon campus, Accra" },
      { course: "Software Development", institution: "University of Ghana", place: "Legon campus, Accra" },
    ],
    VIRTUAL_ACADEMY: [
      { course: "Digital Marketing", institution: "University of Ghana", place: "Online, from anywhere in Ghana" },
      { course: "Data Analytics", institution: "University of Ghana", place: "Online, from anywhere in Ghana" },
    ],
  },
  Nigeria: {
    PHYSICAL_ACADEMY: [
      { course: "Software Development", institution: "Digital Bridge Institute", place: "Lagos campus, Cappa-Oshodi" },
      { course: "Software Development", institution: "Digital Bridge Institute", place: "Kano campus, Katsina Road" },
    ],
    VIRTUAL_ACADEMY: [
      { course: "Data Analytics", institution: "Digital Bridge Institute", place: "Online, from anywhere in Nigeria" },
      { course: "Front-end Application Development", institution: "Digital Bridge Institute", place: "Online, from anywhere in Nigeria" },
    ],
  },
  Kenya: {
    PHYSICAL_ACADEMY: [
      { course: "Software Development", institution: "National Industrial Training Authority (NITA)", place: "Nairobi campus, Industrial Area" },
      { course: "Software Development", institution: "National Industrial Training Authority (NITA)", place: "Athi River campus, Machakos County" },
      { course: "Cybersecurity", institution: "National Industrial Training Authority (NITA)", place: "Kisumu campus", note: "Later intake, expected from mid-2027" },
      { course: "Cybersecurity", institution: "National Industrial Training Authority (NITA)", place: "Mombasa campus", note: "Later intake, expected from mid-2027" },
    ],
    VIRTUAL_ACADEMY: [
      { course: "Cloud Computing", institution: "Strathmore University", place: "Online, from anywhere in Kenya" },
      { course: "Data Analytics", institution: "Strathmore University", place: "Online, from anywhere in Kenya" },
    ],
  },
};

// Soft skills training comes with every academy course; it is not a course to apply for.
export const SOFT_SKILLS_BY_COUNTRY = {
  Zambia: "Every course includes soft skills training, delivered online by Accenture.",
  Ghana: "Every course includes soft skills training, delivered in a hybrid format by the University of Ghana.",
  Nigeria: "Every course includes soft skills training, delivered online by Accenture.",
  Kenya: "Every course includes soft skills training, delivered online by Accenture.",
};

export function getCourseApplyOptions(country, pathwayId) {
  return COURSE_APPLY_OPTIONS[country]?.[pathwayId] || [];
}

// The value saved with the application, e.g. "Cisco Networking – University of Zambia (Great East Road Campus, Lusaka)".
export function describeCourseChoice(option) {
  return option ? `${option.course} – ${option.institution} (${option.place})` : "";
}
