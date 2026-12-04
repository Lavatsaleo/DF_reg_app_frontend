/*
 * Country pages shown after an applicant chooses their country, before consent.
 * Source: "Web page prompts" documents from the country programme managers (November 2026; Nigeria
 * updated 13 November 2026 from "Web page prompts for Nigeria"; Zambia added 17 November 2026 and
 * updated 19 November 2026 from "Web page prompts for Zambia", with the programme-wide age ranges;
 * Ghana updated 4 December 2026 from "Web page information - Ghana updated" and the Ghana programme
 * manager's feedback: year 1 courses, training dates and education limits; ages for every country
 * updated 4 December 2026: Physical 18–33, Virtual 18–34, Digital Entrepreneurship 18–40 years at the
 * time of application),
 * pending copy-edit review. Revise each application cycle.
 *
 * Text blocks: a string is a paragraph; an array of strings is a bulleted list.
 * A country with comingSoon: true shows a "details coming soon" notice instead of pathway content.
 */

const GENERAL_FAQS = {
  multiplePathways: {
    question: "Can I apply for more than one pathway in a single application?",
    answer: [
      "No. Applicants can only apply for one pathway in each application cycle.",
      "Please review all the pathways and choose the one that best matches your interests, experience, career goals and availability. During recruitment, the programme team may recommend a more suitable pathway if another option better matches your skills and goals.",
    ],
  },
  onBehalf: {
    question: "Can someone else apply on my behalf?",
    answer: [
      "No. You must complete and submit the application yourself.",
      "This makes sure the information is accurate and that you understand and agree to the application process. If you need accessibility support, a trusted person may help you through the process, but the information must be your own and you must give your own consent.",
    ],
  },
  successful: {
    question: "How do I know if I am successful?",
    answer: [
      "We will contact all applicants using the email address given in the application. Applicants who move to the next stages will receive information about:",
      ["the basic IT skills assessment (where it applies)", "interviews", "additional verification requirements"],
      "Successful applicants will receive an official email with onboarding instructions, training schedules and the next steps for joining their pathway. Please check your inbox and your spam or junk folder regularly after you apply.",
    ],
  },
  defer: {
    question: "Can I defer my application once it is submitted?",
    answer: [
      "No. Applications cannot be deferred to a future cohort.",
      "If you are selected but cannot take part during the scheduled training period, you may need to apply again when applications reopen. Please apply only if you are confident you can commit to the full training.",
    ],
  },
  provides: {
    question: "What does the programme provide?",
    answer: [
      "Selected participants will receive:",
      [
        "high-quality technical training from qualified instructors",
        "access to learning materials and practical labs",
        "certification preparation support",
        "career readiness and employability skills training",
        "mentorship and coaching",
        "support with referrals to internship and employment opportunities where available",
      ],
      "Additional support may include:",
      [
        "accessible learning environments",
        "sign language interpretation where required",
        "accommodation and support services for eligible participants at the physical academy",
      ],
      "The exact support package depends on the pathway.",
    ],
  },
  device: {
    question: "What if I do not have a digital device?",
    // Shown instead of the general answer on the Virtual Academy page.
    answerByPathway: {
      VIRTUAL_ACADEMY: [
        "The virtual academy is fully online, so you need regular access to a suitable device, such as a laptop or computer, and a reliable internet connection for the whole course.",
        "Without a device and internet access it would be very difficult to take part in live classes and complete the weekly work. We cannot guarantee to provide a device or internet access.",
        "If you do not have them yet, you are welcome to apply in a later intake once you do. You could also look at the physical academy, where you learn in computer labs at the training centre.",
      ],
    },
    answer: [
      "Requirements vary by pathway. Physical academy participants can use the learning facilities, computer labs and training equipment at the training centre.",
      "Virtual academy participants need reliable access to a suitable device, such as a laptop or computer, and an internet connection to take part fully in online learning.",
      "If you do not have access to a device, please say so in your application so the programme team can understand your circumstances and offer guidance where possible. We cannot guarantee access to a device.",
    ],
  },
  certificate: {
    question: "Will I receive a certificate?",
    answer: [
      "Yes. Participants who complete their pathway receive a certificate of completion.",
      "Depending on the pathway, participants may also sit a professional certification exam. Those who pass receive the industry-recognised certification. Certificates show the knowledge and skills you gained and can strengthen your job prospects.",
    ],
  },
};

function whoCanApply(country) {
  return {
    question: "Who can apply?",
    answer: [
      `The Digital Futures ${country} programme is open to persons with disabilities who meet the eligibility requirements for their chosen pathway. Applicants must:`,
      [
        "be aged 18–33 years at the time of application for the physical academy, 18–34 years for the virtual academy, or 18–40 years for Digital Entrepreneurship",
        "show an interest in technology, digital careers or entrepreneurship",
        "have basic digital skills, such as using a computer or smartphone",
        "meet the minimum education requirement for the pathway",
        "be available for the full training programme",
      ],
      "Please read the eligibility criteria for your pathway carefully before you apply.",
    ],
  };
}

function familyMember(country) {
  return {
    question: "Can I apply if I am not a person with a disability, but I have a family member with a disability?",
    answer: [
      "No. The programme is designed for persons with disabilities, and only eligible persons with disabilities can apply.",
      `If you have a family member, friend or colleague with a disability who may benefit, please encourage them to apply and share the application link with them. We welcome applications from eligible persons with disabilities across ${country}.`,
    ],
  };
}

function tuitionFees(country, contactEmail) {
  return {
    question: "Do I need to pay tuition fees?",
    answer: [
      `No. The Digital Futures ${country} programme is free for all selected participants.`,
      "You will never be asked to pay an application, registration, tuition, examination or accommodation fee, or any other charge. If anyone asks you for payment in exchange for admission, training, certification, accommodation, placement or any programme service, please report it immediately.",
      { label: "For safeguarding concerns or to report suspected fraud, contact", email: contactEmail },
    ],
  };
}

const WEST_AFRICA_JOURNEY = [
  "Select the IT academy pathway that best fits you: physical academy, virtual academy or Digital Entrepreneurship. You can only select one pathway.",
  "Check your eligibility by reading the eligibility criteria for your pathway.",
  "Complete the consent check.",
  "Fill out your application. All required fields must be completed.",
  "Submit your application.",
  "Check your application status.",
  "Complete the basic IT skills assessment, done remotely. This is only for applicants who meet the eligibility criteria.",
  "Complete an interview, held remotely.",
  "Successful applicants join their selected or recommended pathway.",
];

const GHANA = {
  journey: WEST_AFRICA_JOURNEY,
  pathways: {
    PHYSICAL_ACADEMY: {
      summary: "Nine months of full-time, residential IT training at the University of Ghana, Legon, where you live and learn on campus.",
      courses: [
        {
          name: "Software Development & AI",
          description: "Learn to build websites, applications and digital solutions, using artificial intelligence (AI) tools to work more productively and creatively.",
          learn: [
            "Website and application development, AI tools, software development practices and real-world projects. This includes advanced programming and software design principles, professional and client-facing workplace readiness, back-end development with Node.js/Express or Python/Django, advanced SQL and database design, Docker, containerisation and DevOps basics, React and full-stack integration, testing, quality assurance and debugging, security for developers, AI-augmented software engineering, an applied practicum or employer-linked project, a capstone project, and certification and career readiness.",
          ],
          certification: "No external certification. You will build a project portfolio, including a GitHub portfolio, and complete practical technical assessments.",
          careers: "Junior Software Developer, Front-End Developer, Web Developer",
        },
        {
          name: "IT Support & Networking",
          description: "Learn to install, maintain, troubleshoot and support computer systems and network infrastructure.",
          learn: [
            "Installation, maintenance, troubleshooting and support of computer systems and network infrastructure. This includes computer hardware fundamentals, operating systems and software troubleshooting, networking fundamentals and cloud networking awareness, security fundamentals for IT support, remote and helpdesk support practice with ticketing systems, cloud and modern IT environments, a capstone project, and certification and career readiness.",
          ],
          certification: "CompTIA Network+",
          careers: "IT Support Officer, Helpdesk Analyst, Technical Support Specialist, Network Support Technician, Systems Support Assistant, IT Administrator, Service Desk Analyst",
        },
      ],
      location: [
        "University of Ghana, Legon campus, Accra: ground floor of the Assistive Technology Lab, University of Ghana Information Technology Directorate (UGITD).",
        "The academy is a fully accessible environment where participants live and learn on campus for the whole training period. Free hostel accommodation, aid support and sign language interpreters are provided for successful candidates for the duration of the training.",
      ],
      dates: ["Training is expected to run for nine months, from March to November 2027, followed by internship and employment preparation activities."],
      provides: [
        "Technical training delivered by qualified instructors",
        "Accessibility and inclusion support",
        "A residential facility and reasonable accommodation",
        "Access to learning materials and practical labs",
        "Certification preparation support",
        "Career readiness and employability skills training",
        "Soft skills training, delivered in a hybrid format by the University of Ghana, with a digital certificate of completion",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
      ],
      expected: [
        "Live on campus for the full programme",
        "Attend all scheduled classes and practical sessions",
        "Complete assignments and projects",
        "Take part in mentorship and career readiness activities",
        "Sit certification examinations where required",
        "Follow programme rules, safeguarding requirements and codes of conduct",
      ],
      eligibility: [
        "Be aged 18–33 years at the time of application",
        "Be a person with a disability",
        "Be willing to stay on the University of Ghana campus for nine months",
        "Be available to attend training for the full nine months",
        "Show an interest in a career in IT and technology",
        "Hold a bachelor's degree in any field",
      ],
    },
    VIRTUAL_ACADEMY: {
      summary: "Four months of online IT training with periodic in-person sessions, open to applicants from all regions of Ghana.",
      learning: [
        "The virtual academy is delivered mainly online through Microsoft Teams, Zoom and the programme's learning management system (LMS), with periodic in-person engagement.",
      ],
      courses: [
        {
          name: "Data Analytics & AI",
          description: "Learn to collect, manage, analyse and visualise data, and to communicate insights that help organisations make decisions.",
          learn: [
            "Data collection, management, analysis and visualisation, and communicating insights for decision-making.",
          ],
          certification: "CompTIA Data+",
          careers: "Data Analyst, Business Analyst, Business Intelligence (BI) Analyst, Monitoring, Evaluation and Learning (MEL) Officer",
        },
        {
          name: "Digital Marketing",
          description: "Learn to plan, create, manage and measure digital marketing campaigns across online platforms.",
          learn: [
            "Digital literacy and professional foundations, digital marketing fundamentals and content strategy, social media marketing and Meta Ads Manager, search engine optimisation and Google marketing tools, e-commerce fundamentals and conversion rate optimisation, analytics, measurement and campaign reporting, a capstone project, and certification and career readiness.",
          ],
          certification: "Meta Certified Digital Marketing Associate",
          careers: "Digital Marketing Officer, Social Media Manager, Content Creator, SEO Specialist, Marketing Assistant, Digital Advertising Associate, Communications Officer, Freelance Digital Marketer",
        },
      ],
      location: ["The virtual academy is delivered online by the University of Ghana, with periodic in-person engagement. It is open to applicants from all regions of Ghana."],
      dates: ["Training is expected to run for four months, from March to June 2027."],
      provides: [
        "Technical training delivered by qualified instructors",
        "Access to learning materials and practical labs on a learning management system",
        "Certification preparation support",
        "Career readiness and employability skills training",
        "Soft skills training, delivered in a hybrid format by the University of Ghana, with a digital certificate of completion",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
        "Data costs to take part in the training",
      ],
      eligibility: [
        "Be a young woman or young man with a disability",
        "Be aged 18–34 years at the time of application",
        "Hold a minimum of a diploma in any field",
        "Show an interest in technology and digital careers",
        "Have access to a laptop or computer and a stable internet connection",
        "Be available for the whole programme",
        "Be committed to completing assignments, projects and assessments",
      ],
    },
    DIGITAL_ENTREPRENEURSHIP: {
      summary: "A four-month hybrid programme delivered by Sightsavers with Mind Builders Africa Foundation, the programme's business development services partner, open to applicants from all regions of Ghana.",
      learning: [
        "Digital Entrepreneurship has the lowest barrier to entry: it needs only secondary school education and basic digital literacy. It supports young persons with disabilities to develop the skills, knowledge, networks and resources to start and grow sustainable digital businesses, combining entrepreneurship training, digital skills, business coaching, mentorship and access to start-up funding opportunities.",
        "The four-month hybrid model aims for about 70% in-person and 30% online time, and may include:",
        [
          "in-person sessions: discussion, mentoring, hands-on practice and peer learning",
          "digital and self-paced parts: short lessons, templates and take-home tasks delivered through low-bandwidth channels such as WhatsApp, SMS or a simple learning platform",
        ],
      ],
      courses: [
        {
          name: "Curriculum overview",
          description: "The pathway helps participants set up and grow technology-enabled businesses.",
          learn: [[
            "Entrepreneurial mindset and foundations",
            "Digital business models",
            "Market research and validation",
            "Business planning and formalisation",
            "Digital marketing and online presence",
            "Digital sales and e-commerce operations",
            "Financial management",
            "AI and automation for nano and micro entrepreneurs",
            "Digital tools, data protection and cybersecurity",
            "Customer relationship and reputation management",
            "Growth, networking and sustainability",
            "Green digital skills",
            "Capstone: pitching and launch plan",
          ]],
        },
      ],
      location: ["Open to applicants from all regions of Ghana."],
      dates: ["Training is expected to run for four months, from April to July 2027. Participants who complete the training can apply for a grant, and grant recipients receive mentorship to start their business."],
      eligibility: [
        "Be a person with a disability",
        "Be aged 18–40 years at the time of application",
        "Have basic numeracy and digital literacy skills",
        "Live in Ghana",
        "Be available for the training",
        "Have a basic business idea or an existing business",
        "Have completed at least Senior High School (SHS)",
        "Have a nano enterprise (1–2 employees) or micro enterprise (3–5 employees)",
        "Show passion, interest and motivation to start or grow a digital enterprise",
        "Clearly define the problem the business will solve, understand the target audience and offer a logical digital-led solution",
        "Have a business with socio-economic impact, such as the potential to create jobs or benefit the community",
      ],
    },
  },
  faqs: [
    {
      question: "Who can apply?",
      answer: [
        "The Digital Futures Ghana programme is open to persons with disabilities who meet the eligibility requirements for their chosen pathway. Applicants must:",
        [
          "be aged 18–33 years at the time of application for the physical academy, 18–34 years for the virtual academy, or 18–40 years for Digital Entrepreneurship",
          "meet the minimum education requirement for the pathway: a bachelor's degree for the physical academy, a diploma for the virtual academy, or Senior High School (SHS) for Digital Entrepreneurship",
          "show an interest in technology, digital careers or entrepreneurship",
          "have basic digital skills, such as using a computer or smartphone",
          "be available for the full training programme",
        ],
        "Please read the eligibility criteria for your pathway carefully before you apply.",
      ],
    },
    GENERAL_FAQS.multiplePathways,
    GENERAL_FAQS.onBehalf,
    familyMember("Ghana"),
    GENERAL_FAQS.successful,
    GENERAL_FAQS.defer,
    tuitionFees("Ghana", "ratengdem@sightsavers.org"),
    GENERAL_FAQS.provides,
    GENERAL_FAQS.device,
    GENERAL_FAQS.certificate,
    {
      question: "Where will the training take place?",
      answer: [[
        "Physical academy: Assistive Technology Lab, University of Ghana Information Technology Directorate (UGITD), Accra",
        "Virtual academy: online with the University of Ghana, through Microsoft Teams, Zoom and the programme learning management system (LMS)",
        "Digital Entrepreneurship: a hybrid of online and in-person learning managed by Mind Builders Africa Foundation, with priority given to in-person participation where possible",
      ]],
    },
    {
      question: "How long does the training last?",
      answer: [
        [
          "Physical academy: nine months (March to November 2027)",
          "Virtual academy: four months (March to June 2027)",
          "Digital Entrepreneurship: four months (April to July 2027)",
        ],
        "All pathways include mentorship, internship preparation, job-readiness activities or business support after the training.",
      ],
    },
  ],
};

const KENYA = {
  journey: [
    "Select the IT academy pathway that best fits you: physical academy, virtual academy or Digital Entrepreneurship, then choose Kenya.",
    "Check your eligibility against the criteria for your pathway.",
    "Complete the consent check. This confirms you agree to apply and to how we will use your information.",
    "Fill out your application. The application portal has been tested by young people with many different disabilities. If you need help, a family member, caregiver or organisation of persons with disabilities (OPD) can support you.",
    "Submit your application.",
    "Check your application status on the portal.",
    "Complete a basic IT skills assessment (physical and virtual academy only). This is done remotely, and you can ask for reasonable accommodation.",
    "Complete an interview. This is held remotely, with sign language interpretation or other support if you need it.",
  ],
  pathways: {
    PHYSICAL_ACADEMY: {
      summary: "Nine months of full-time, hands-on IT training in a classroom and computer lab, with an instructor in the room. It suits you if you want to build deep technical skills and can attend in person every week for the whole course.",
      courses: [
        {
          name: "Software Development",
          description: "Learn to build working software, web and mobile applications from the ground up. This is the course Kenyan employers ask for most: software development makes up almost 4 in 10 IT job vacancies in Kenya.",
          learn: [
            "You start with digital and professional foundations, then learn:",
            [
              "programming fundamentals in JavaScript and Python",
              "mobile app development",
              "databases (SQL) and connecting applications through APIs",
              "working in a team with Git, plus DevOps basics",
              "testing, debugging and writing secure code",
              "using AI tools responsibly in software development",
              "cloud fundamentals for developers",
            ],
            "You finish with a real project for an employer and a capstone project for your portfolio. Employability skills are built in throughout.",
          ],
          certification: "There is no single industry certificate for entry-level software developers, and employers in Kenya told us they value a strong portfolio most. You will graduate with a portfolio of working projects, an employer-linked project record and a certificate of completion from Strathmore University, which is delivering the training and certification.",
          careers: "Junior Software Developer, Junior Web or Mobile App Developer, Software Tester (QA), Junior Back-end Developer",
        },
      ],
      location: [
        "Training is delivered by Strathmore University, which also awards the certificate, and hosted by the National Industrial Training Authority (NITA), a national public training institution. In this cycle the physical academy runs at two NITA campuses:",
        [
          "NITA Nairobi: Commercial Street, Industrial Area, Nairobi",
          "NITA Athi River: Namanga Road, Athi River / Kitengela border, Machakos County",
        ],
        "NITA has carried out accessibility audits of its campuses with the programme, and accessibility improvements are being completed before training begins. Accommodation will be provided in the NITA hostels. The NITA campuses in Kisumu and Mombasa are expected to join in a later intake, from mid-2027.",
      ],
      dates: ["Training is expected to run for nine months, from March to November 2027, and includes job-readiness support. After the nine months, learners move on to six months of internship where opportunities arise."],
      provides: [
        "Free, full-time technical training delivered by qualified instructors",
        "Access to computer labs, software and learning materials",
        "Reasonable accommodation for your disability, such as Kenyan Sign Language interpreters, screen readers and other assistive technology, and accessible learning materials",
        "Support from learner-support assistants throughout the course",
        "Preparation for, and the exam fee for, the industry certification linked to your course (where the course leads to one)",
        "Employability and soft skills training, including CV writing, interview practice and workplace readiness",
        "Mentorship and coaching",
        "Support to prepare for and apply to internships and jobs with employers, including members of the Kenya Business and Disability Network (KBDN)",
      ],
      expected: [
        "Attend training for the full nine months and take part in all practical sessions",
        "Complete your assignments, assessments and final projects within set timelines",
        "Take part in follow-up surveys if called upon during the course and after completion, so that we can learn how the programme helped you",
      ],
      eligibility: [
        "Be a person with a disability",
        "Be aged 18–33 years at the time of application",
        "Have a bachelor's degree",
        "Live in Kenya",
        "Be able to attend in person at NITA Nairobi or NITA Athi River for the full nine months",
        "Be able to read and write in English and have basic numeracy",
        "Show an interest in a career in IT and technology",
      ],
      note: "Women with disabilities are strongly encouraged to apply.",
    },
    VIRTUAL_ACADEMY: {
      summary: "A fully online academy delivered by Strathmore University, about 13 hours a week for 16 weeks. You can join from anywhere in Kenya.",
      learning: [
        "The virtual academy is fully online. It is delivered by Strathmore University through its online learning platform, which is designed to work on low-bandwidth connections. Each week combines live, interactive online classes with an instructor and guided practice you complete in your own time. The course takes about 13 hours a week, and the learning platform tracks your progress so tutors can step in early if you need support.",
      ],
      courses: [
        {
          name: "Data Analytics",
          description: "Learn to turn raw data into clear insights and dashboards that help organisations make decisions. Data analytics is the second most in-demand IT skill in Kenya, making up almost 1 in 5 IT job vacancies. This is a 16-week (about four-month) entry-level course for people new to data; no technical background is needed.",
          learn: [
            [
              "digital and professional foundations",
              "cleaning and organising data with spreadsheets and SQL",
              "analysing data with Python (pandas)",
              "building accessible dashboards in Microsoft Power BI or Tableau",
              "statistical thinking and an introduction to R",
              "using AI tools to speed up analysis, and checking their results",
            ],
            "You finish with a capstone project and a portfolio of at least two analysis projects.",
          ],
          certification: "Expected to be Microsoft Power BI Data Analyst Associate (PL-300)",
          careers: "Junior Data Analyst, Reporting or Business Intelligence Assistant, Monitoring and Evaluation (Data) Assistant",
        },
      ],
      location: ["You can join from anywhere in Kenya. You will need regular access to a laptop or computer and a reliable internet connection."],
      dates: ["The first cohort is expected to start in March 2027 and finish around June 2027. Further cohorts will follow."],
      provides: [
        "Free online training with live tutor support",
        "Access to the learning platform, software and learning materials",
        "Reasonable accommodation for your disability, such as sign language interpretation for live sessions, captioning and screen-reader-accessible materials",
        "Preparation for, and the exam fee for, your industry certification",
        "Employability skills, mentorship and links to internships and jobs",
      ],
      expected: [
        "Attend your live sessions",
        "Complete your weekly learning and assessments",
        "Take part in follow-up surveys",
      ],
      eligibility: [
        "Be a person with a disability aged 18–34 years at the time of application and living in Kenya",
        "Hold a diploma",
        "Be able to read and write in English and have basic numeracy",
        "Have regular access to a laptop or computer and the internet",
        "Be available for about 13 hours a week for 16 weeks",
      ],
    },
    DIGITAL_ENTREPRENEURSHIP: {
      summary: "A hybrid programme with Strathmore University that combines in-person workshops in Nairobi with online learning, followed by business support.",
      learning: [
        "Digital Entrepreneurship combines in-person workshops with online learning. It is delivered with Strathmore University and runs for about six months, including 40 hours of structured training. Business support continues after the training ends.",
        "In-person learning takes place at the iBizAfrica lab at Strathmore University, Nairobi. Online sessions use Strathmore's online learning platform, which is designed to work on low-bandwidth connections.",
      ],
      courses: [
        {
          name: "Digital Entrepreneurship",
          description: "A practical programme for young people with disabilities who want to start or grow a business, or earn income through online and freelance work, using digital tools.",
          learn: [[
            "developing and testing a business idea",
            "using digital tools to run a business",
            "digital marketing and selling online",
            "financial management and record-keeping",
            "registering and formalising a business",
            "accessing finance and pitching your business",
            "freelancing and online platform work",
          ]],
          afterTraining: "At least six months of mentorship and business development support. Participants can also pitch for seed funding, which is awarded competitively and managed by a regulated financial institution.",
          certification: "Certificate of completion from Strathmore University",
          careers: "Digital business owner, freelancer or online service provider, self-employed digital professional",
        },
      ],
      location: ["Participants must be based in Nairobi and its environs. The in-person sessions are in Nairobi, and applicants must be able to attend them."],
      dates: ["Expected to start in March 2027."],
      eligibility: [
        "Be a person with a disability aged 18–40 years at the time of application and living in Kenya",
        "Have a business idea or an early-stage business",
        "Be able to attend the in-person sessions in Nairobi and complete the online learning",
      ],
      note: "Women with disabilities are especially encouraged to apply: we aim for three in four places in this pathway to go to women.",
    },
  },
  faqs: [
    {
      question: "Who can apply?",
      answerByPathway: {
        PHYSICAL_ACADEMY: ["Young women and men with disabilities who live in Kenya, are aged 18–33 years at the time of application and meet the other criteria under Who can apply. Women with disabilities are strongly encouraged to apply."],
        VIRTUAL_ACADEMY: ["Young women and men with disabilities who live in Kenya, are aged 18–34 years at the time of application and meet the other criteria under Who can apply. Women with disabilities are strongly encouraged to apply."],
        DIGITAL_ENTREPRENEURSHIP: ["Young women and men with disabilities who live in Kenya, are aged 18–40 years at the time of application and meet the other criteria under Who can apply. Women with disabilities are strongly encouraged to apply."],
      },
      answer: ["Young women and men with disabilities who live in Kenya and meet the eligibility criteria for their chosen pathway: aged 18–33 years for the physical academy, 18–34 years for the virtual academy and 18–40 years for Digital Entrepreneurship, at the time of application. Women with disabilities are strongly encouraged to apply."],
    },
    {
      question: "Can I apply for more than one pathway in a single application?",
      answer: ["No. Please choose the one pathway that best fits your goals and availability."],
    },
    {
      question: "Can someone else apply on my behalf?",
      answer: ["A family member, caregiver or OPD can help you complete the application. However, the application must be in your name and you must give your own consent through the consent check."],
    },
    {
      question: "Can I apply if I am not a person with a disability, but I have a family member with a disability?",
      answer: ["No. The programme is for young people with disabilities. You are welcome to help your family member apply."],
    },
    {
      question: "How do I know if I am successful?",
      answer: ["You can check your application status on the portal. We will also offer feedback by the communication method you choose in your application."],
    },
    {
      question: "Can I defer my application once it is submitted?",
      answer: ["Please contact us as soon as possible. Where places allow, we may consider you for a later intake."],
    },
    {
      question: "Do I need to pay tuition fees?",
      answer: ["No. Training is free for everyone selected."],
    },
    {
      question: "What does the programme provide?",
      answer: ["Free training, learning materials, reasonable accommodation for your disability, certification support, employability training, business development support and mentorship. The pathway details above explain what each pathway offers."],
    },
    {
      question: "What if I do not have a digital device?",
      answerByPathway: {
        PHYSICAL_ACADEMY: ["You do not need your own device. Physical academy learners use the computer labs at the NITA campus."],
        VIRTUAL_ACADEMY: [
          "The virtual academy is fully online, so you need regular access to a suitable device, such as a laptop or computer, and a reliable internet connection for the whole 16 weeks.",
          "Without a device and internet access it would be very difficult to take part in live classes and complete the weekly work. We cannot guarantee to provide a device or internet access.",
          "If you do not have them yet, you are welcome to apply in a later intake once you do. You could also look at the physical academy, where you learn in the computer labs at NITA.",
        ],
        DIGITAL_ENTREPRENEURSHIP: ["You will need regular access to a smartphone or computer and the internet for the online parts of the programme. Tell us about your device and internet access in your application."],
      },
      answer: ["Physical academy learners use the computer labs at the NITA campus. For the virtual academy and Digital Entrepreneurship, tell us about your device and internet access in your application."],
    },
    {
      question: "Will I receive a certificate?",
      answer: ["Yes. Everyone who completes the course receives a certificate of completion. Where your course leads to an industry certification, we will prepare you for the exam and cover the exam fee."],
    },
    {
      question: "What support is available for my disability?",
      answer: ["Tell us what you need in your application. Support can include Kenyan Sign Language interpreters, screen readers and other assistive technology, accessible learning materials, learner-support assistants and accessible venues."],
    },
    {
      question: "What happens after I finish?",
      answer: ["During the training we offer employability skills training, mentorship, career fairs, industry exposure and linkage activities to help you find an internship, a job or self-employment. This includes links to employers in the Kenya Business and Disability Network, mentorship and, for entrepreneurs, business support and the chance to pitch for seed funding."],
    },
  ],
};

const NIGERIA = {
  journey: WEST_AFRICA_JOURNEY,
  pathways: {
    PHYSICAL_ACADEMY: {
      summary: "Nine months of full-time, in-person software development training at the Digital Bridge Institute (DBI) campuses in Lagos and Kano.",
      learning: [
        "In this first year, Software Development is the only physical academy course, with 50 places at each DBI campus. In later years the programme plans to add courses such as Cybersecurity, Cloud Computing and Data Analytics, guided by industry demand and employment trends.",
      ],
      courses: [
        {
          name: "Software Development",
          description: "Develop practical software engineering skills through hands-on training in programming, full-stack application development, databases, testing, cloud deployment and collaborative coding. You will learn to build and deploy real-world applications, use AI-assisted development responsibly, and build a portfolio to show employers and clients. The course also covers foundational digital skills for people new to technology, AI and automation, gig economy and freelancing skills, and product management fundamentals.",
          learn: [
            "Programming fundamentals, computational thinking, full-stack web development, database management, software testing, cloud deployment, version control using Git, and responsible use of AI coding tools. Training combines classroom instruction, hands-on coding projects, collaborative development and practical application deployment.",
          ],
          careers: "Junior Software Developer, Full-Stack Developer, Front-End Developer, Back-End Developer, Web Application Developer",
        },
      ],
      location: [
        "Training is delivered in person at the Digital Bridge Institute (DBI) campuses:",
        [
          "Lagos: No. 1 Nitel Road, Cappa-Oshodi, Lagos",
          "Kano: Plot 532 Katsina Road, by the airport roundabout, Kano",
        ],
        "The training centres are fully accessible and equipped for hands-on technical training. Free hostel accommodation, aid support and sign language interpreters are provided for successful candidates for the duration of the training.",
      ],
      dates: ["Training is expected to run for nine months, from March to November 2027, followed by internship and employment preparation activities."],
      provides: [
        "Technical training delivered by qualified instructors",
        "Access to learning materials and practical labs",
        "Building a portfolio on GitHub and similar platforms",
        "Career readiness and employability training",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
        "Access to computer labs, software and learning materials",
        "Reasonable accommodation for your disability, such as sign language interpreters, screen readers and other assistive technology, and accessible learning materials",
      ],
      expected: [
        "Attend training for the full nine months and take part in all practical sessions",
        "Complete your assignments, assessments and final project",
        "Take part in follow-up surveys after you finish, so we can learn how the programme helped you",
      ],
      eligibility: [
        "Be aged 18–33 years at the time of application",
        "Be a person with a disability",
        "Be available to attend training in person for the full nine months at either the Lagos or Kano academy",
        "Show an interest in a career in IT and technology",
        "Have basic IT skills, such as using a computer and basic software like Microsoft Word",
        "Hold at least a Higher National Diploma (HND) or a bachelor's degree in any field",
      ],
      note: "Training is free. Eligible and selected candidates are not expected to pay anything to anybody to be part of the programme.",
    },
    VIRTUAL_ACADEMY: {
      summary: "Four months of online IT training. Candidates from anywhere in Nigeria can apply if they meet the eligibility criteria.",
      learning: [
        "Learning is delivered online through Zoom or Microsoft Teams, together with self-paced study on the programme's learning management system (LMS).",
      ],
      courses: [
        {
          name: "Data Analytics",
          description: "Build practical data analysis skills through hands-on training in data management using Excel, SQL, Python, Power BI and business reporting. You will learn to turn data into actionable insights, create interactive dashboards, explain findings to non-technical audiences, and build a professional portfolio.",
          learn: [
            "Data cleaning and preparation, SQL for data analysis, descriptive statistics, Python (pandas), data visualisation with Microsoft Power BI, and data storytelling. Training combines hands-on analysis of real-world datasets, dashboard development, automating analytical tasks, responsible use of AI tools, and a professional portfolio of data products.",
          ],
          careers: "Data Analyst, Business Intelligence (BI) Analyst, Monitoring, Evaluation and Learning Data Officer, Data Visualisation Specialist, Reporting Analyst",
        },
        {
          name: "Web / Front-end Development",
          description: "Build practical web development skills through hands-on training in HTML, CSS, JavaScript, React and accessible user interface design. You will learn to create responsive, interactive and inclusive web applications that meet international accessibility standards, and build a professional portfolio.",
          learn: [
            "HTML5, CSS3, JavaScript, React, responsive web design, web accessibility (WCAG 2.2 AA), user interface development, testing techniques, and responsible use of AI-assisted development tools. Training combines hands-on coding projects, accessibility-focused development, portfolio creation and practical experience building modern web applications.",
          ],
          careers: "Front-End Developer, Web Developer, UI Developer, Accessibility Specialist",
        },
      ],
      location: ["Online, so you can take part from anywhere in Nigeria. Candidates from any state can apply if they meet the virtual academy eligibility criteria."],
      dates: ["Training is expected to run for four months: February to May 2027 for cohort 1, and August to November 2027 for cohort 2, followed by mentorship, internship and employment preparation activities."],
      provides: [
        "Technical training delivered by qualified instructors",
        "Access to learning materials and practical labs on the learning management system",
        "Certification preparation support",
        "Career readiness and employability training",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
        "Reasonable accommodation for your disability, such as sign language interpretation for live sessions, captioning and screen-reader-accessible materials",
      ],
      expected: [
        "Attend your live sessions",
        "Complete your weekly learning and assessments",
        "Take part in follow-up surveys",
      ],
      eligibility: [
        "Be aged 18–34 years at the time of application",
        "Be a person with a disability",
        "Be available for the full four months of online training, about 13 hours a week for 16 weeks",
        "Own or have regular access to a digital device, such as a laptop or tablet, and the internet",
        "Show an interest in a career in IT and technology",
        "Have basic IT skills, such as using a computer and basic software like Microsoft Word",
        "Hold at least an Ordinary National Diploma (OND) or NCE in any field",
      ],
      note: "Training is free. Eligible and selected candidates are not expected to pay anything to anybody to be part of the programme.",
    },
    DIGITAL_ENTREPRENEURSHIP: {
      summary: "A three-month hybrid programme for young micro and nano entrepreneurs with disabilities, with in-person classes prioritised. Candidates in Lagos, Kano, Abuja and Rivers State are particularly encouraged to apply.",
      learning: [
        "The programme equips young micro and nano entrepreneurs, particularly persons with disabilities, with practical entrepreneurship, digital, financial, green and business management skills to launch, formalise, manage and grow viable digital or digitally enabled enterprises. It helps you move from idea to action and prepares you to present a credible business pitch and launch plan for post-training support or grant opportunities.",
        "Learning is hybrid, both in person and online through Zoom or Microsoft Teams, with in-person classes prioritised.",
      ],
      courses: [
        {
          name: "Curriculum overview",
          learn: [[
            "Entrepreneurial mindset and foundations",
            "Digital business models",
            "Market research and validation",
            "Business planning and formalisation",
            "Digital marketing and online presence",
            "Digital sales and e-commerce operations",
            "Financial management",
            "AI and automation for nano and micro entrepreneurs",
            "Digital tools, data protection and cybersecurity",
            "Customer relationship and reputation management",
            "Growth, networking and sustainability",
            "Green digital skills",
          ]],
          careers: "Starting a new business, or growing an existing one, that is digitally native (for example digital marketing, digital educational content, or mobile apps and solutions) or digitally transformed (for example using a digital payment platform such as Moniepoint, WhatsApp to engage customers, or digital invoicing)",
        },
      ],
      location: ["Hybrid: in person and online through Zoom or Microsoft Teams, with in-person classes prioritised. Candidates who live in Lagos, Kano, Abuja and Rivers State are particularly encouraged to apply."],
      dates: ["Training is expected to run for three months per cohort: April to June 2027 (cohort 1), August to October 2027 (cohort 2) and December 2027 to February 2028 (cohort 3). Participants who complete the training can apply for grant funding, and grant recipients receive mentorship to start their business."],
      provides: [
        "Technical training delivered by qualified instructors",
        "Access to learning materials and practical labs on the learning management system",
        "Certification preparation support",
        "Career readiness and employability training",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
      ],
      eligibility: [
        "Be aged 18–40 years at the time of application",
        "Be a person with a disability",
        "Be available for the full three months of training, in person and online",
        "Show an interest in starting a business or growing an existing business using digital technology",
        "Have basic IT skills, such as using a smartphone or computer",
        "Own or have access to a digital device, such as a laptop or tablet",
        "Have completed secondary school, with at least WAEC, NECO or GCE",
      ],
    },
  },
  faqs: [
    whoCanApply("Nigeria"),
    GENERAL_FAQS.multiplePathways,
    GENERAL_FAQS.onBehalf,
    familyMember("Nigeria"),
    GENERAL_FAQS.successful,
    GENERAL_FAQS.defer,
    tuitionFees("Nigeria", "faliu@sightsavers.org"),
    GENERAL_FAQS.provides,
    GENERAL_FAQS.device,
    GENERAL_FAQS.certificate,
    {
      question: "Where will the training take place?",
      answer: [[
        "Physical academy, Lagos: Digital Bridge Institute (DBI), No. 1 Nitel Road, Cappa-Oshodi, Lagos",
        "Physical academy, Kano: Digital Bridge Institute (DBI), Plot 532 Katsina Road, by the airport roundabout, Kano",
        "Virtual academy: online through Microsoft Teams, Zoom and the programme learning management system (LMS)",
        "Digital Entrepreneurship: a hybrid of online and in-person learning, with priority given to in-person participation where possible",
      ]],
    },
    {
      question: "How long does the training last?",
      answer: [
        [
          "Physical academy: nine months (March to November 2027)",
          "Virtual academy: four months per cohort (February to May 2027, and August to November 2027)",
          "Digital Entrepreneurship: three months per cohort (starting in April 2027)",
        ],
        "All pathways include mentorship, internship preparation, job-readiness activities or business support after the training.",
      ],
    },
  ],
};

const ZAMBIA = {
  journey: [
    "Select the IT academy pathway that best fits you: physical academy, virtual academy or Digital Entrepreneurship. You can only select one pathway.",
    "Check your eligibility by reading the eligibility criteria for your pathway.",
    "Complete the consent check.",
    "Fill out your application. All required fields must be completed.",
    "Submit your application.",
    "Check your application status.",
    "Complete the basic IT skills assessment, done remotely.",
    "Complete an interview, held remotely.",
  ],
  pathways: {
    PHYSICAL_ACADEMY: {
      summary: "In-person IT training from April to December 2027: Cisco Networking at the University of Zambia in Lusaka, or Data Analytics and Business Intelligence at Zambia University College of Technology in Ndola.",
      learning: [
        "Build practical skills in networking, cybersecurity, digital infrastructure and data analysis through hands-on classroom learning and lab-based exercises. The programme prepares participants for globally recognised Cisco or data analytics certifications and entry-level careers in the IT sector and in data analysis.",
        "Participants learn networking fundamentals, cybersecurity concepts, Linux essentials, Python essentials, digital problem-solving and workplace readiness skills, and complete a portfolio assessment. Training combines classroom instruction, practical lab exercises and independent study.",
      ],
      courses: [
        {
          name: "Cisco Networking (University of Zambia, Lusaka)",
          description: "Learn network fundamentals, switching, routing, wireless, security and automation, with lab work, academy assessments and completion certificates that prepare you for the separate professional exam.",
          learn: [
            "Single-area OSPFv2 concepts and configuration, network security concepts, ACLs for IPv4 configuration, NAT for IPv4, WAN concepts, VPN and IPsec concepts, QoS concepts, network management, network troubleshooting, network virtualisation and network automation.",
            "Training runs from April to December 2027. Classes run between 3pm and 5pm.",
            "Equipment for this course: a laptop with an Intel Core Ultra 7 processor, Windows 11 and an Nvidia graphics card (GPU), and a 16 GB USB storage device for class projects.",
          ],
          certification: "Cisco IT Essentials / Cisco Certified Network Associate (CCNA)",
          careers: "Network Support Technician, IT Support Officer, Junior Cybersecurity Analyst",
        },
        {
          name: "Data Analytics and Business Intelligence (Zambia University College of Technology, Ndola)",
          description: "Learn to collect, analyse and present data so organisations can make better decisions.",
          learn: [
            [
              "Foundations: data literacy and ethics, spreadsheet analytics, statistics for analytics, and databases and SQL",
              "Analysis and visualisation: Python for data analysis, data wrangling and exploratory analysis, and data visualisation and dashboards",
              "Applied analytics and capstone: inferential statistics and predictive modelling, data storytelling and communication, a capstone project, and career readiness",
            ],
            "Training runs from mid-April to mid-December 2027. Classes run between 2pm and 5pm.",
          ],
          certification: "Data analytics certification: Python Essentials and a portfolio assessment",
          careers: "Junior Data Analyst, Operations Analyst",
        },
      ],
      location: [
        "Training takes place at two centres. Both are fully accessible and have facilities for hands-on technical training.",
        [
          "University of Zambia, Great East Road Campus (Main Campus), Lusaka: Cisco Networking",
          "Zambia University College of Technology (ZUT), Kalewa Road, Northrise, Ndola, Copperbelt Province: Data Analytics and Business Intelligence",
        ],
      ],
      dates: [
        "Training is expected to run from April 2027 to December 2027, followed by internship and employment preparation activities:",
        [
          "Cisco Networking (University of Zambia): April to December 2027",
          "Data Analytics and Business Intelligence (ZUT): mid-April to mid-December 2027",
        ],
      ],
      provides: [
        "Technical training delivered by qualified instructors",
        "Access to learning materials and practical labs",
        "Certification preparation support",
        "Career readiness and employability training",
        "Mentorship and coaching",
        "Support with referrals to internship and job placement opportunities where available",
      ],
      eligibility: [
        "Be aged 18–33 years at the time of application",
        "Be a person with a disability",
        "Be available to attend training for the full period, from April to December 2027",
        "Show an interest in a career in IT and technology",
        "Hold a bachelor's degree in any field",
      ],
    },
    VIRTUAL_ACADEMY: {
      summary: "Four-month intakes of mainly online, self-paced IT training with trainer support and one face-to-face day each month.",
      learning: [
        "The training is delivered mainly online, so you can learn from home, the office, a library or any suitable location. Learning is self-paced with trainer support, with one face-to-face session each month for interaction, guidance and practical learning as needed. This blended approach offers flexibility while making sure you are in regular contact with your trainer.",
        "Classes run in the morning (8am to 12pm) and the afternoon (2pm to 5pm). The monthly face-to-face day also has morning and afternoon sessions.",
      ],
      courses: [
        {
          name: "Data Analytics (University of Zambia)",
          description: "Learn data preparation, Excel analysis, introductory SQL and Power BI, then build a dashboard and explain findings from a practical dataset.",
          learn: [
            "Online classes, with one face-to-face day each month. Face-to-face sessions are held in Lusaka, Chilanga, Kafue, Chongwe, Chisamba and Chibombo, but people from other provinces can apply.",
          ],
          certification: "University of Zambia (UNZA) Advanced Certificate",
          careers: "Junior Data Analyst, Business Intelligence (BI) Analyst, Reporting or Operations Analyst",
        },
        {
          name: "Digital Marketing, E-Commerce and Content Creation (Zambia University College of Technology)",
          description: "Learn to promote products and services, reach target audiences, build customer relationships and measure marketing performance using digital technologies.",
          learn: [
            "Online classes, with one face-to-face day each month. Face-to-face sessions are held in Ndola, Kitwe, Chingola, Mufulira, Luanshya, Kalulushi and Masaiti, but people from other provinces can apply.",
          ],
          certification: "Google Digital Marketing",
          careers: "Self-employed, supporting business owners, or working for a company to monitor and improve marketing and sales",
        },
      ],
      location: [
        "Mainly online, with one face-to-face day each month:",
        [
          "Data Analytics: Lusaka, Chilanga, Kafue, Chongwe, Chisamba and Chibombo",
          "Digital Marketing: Ndola, Kitwe, Chingola, Mufulira, Luanshya, Kalulushi and Masaiti",
        ],
        "People from other provinces can apply.",
      ],
      dates: [
        "Training runs between April and December 2027 in two four-month intakes:",
        ["April to July 2027", "October 2027 to January 2028"],
        "Selected applicants will be told which intake they join.",
      ],
      eligibility: [
        "Be aged 18–34 years at the time of application",
        "Be a person with a disability",
        "Have access to a laptop, iPad, Android phone or iPhone",
        "Be available to attend training for the full four months",
        "Show an interest in a career in IT and technology",
        "Hold a diploma in any field",
      ],
    },
    DIGITAL_ENTREPRENEURSHIP: {
      summary: "A blended programme in Lusaka, with intakes from April to December 2027, for young people with disabilities who want to start or grow a digital business.",
      learning: [
        "The curriculum uses a blended approach. Face-to-face sessions are for discussion, mentoring, practical exercises and peer learning. Self-paced digital lessons, templates and tasks are delivered through low-bandwidth platforms such as WhatsApp, SMS or a simple learning platform. This gives flexibility while making sure you have regular trainer support.",
        "Most of the time is in person (22.5 hours) for trust-building, hands-on practice and peer learning. The digital parts (17.5 hours) are for preparation, tool walkthroughs and take-home tasks. Face-to-face sessions are two days a week and online sessions one day a week.",
      ],
      courses: [
        {
          name: "Digital Entrepreneurship",
          description: "Develop the skills to start and run a technology-enabled business.",
          learn: [[
            "Entrepreneurial skills: spotting opportunities, planning, problem-solving and financial decision-making",
            "Digital and technical skills: using platforms, digital marketing, e-commerce operations, and AI and automation tools",
            "Social and business skills: customer relationship management, negotiation and networking",
            "Personal management skills: goal setting, resilience, and managing workload and burnout",
          ]],
          certification: "Certificate of completion. You are assessed through module worksheets, checklists and short demos, and a final capstone pitch and launch plan. To complete, you need to attend at least 80% of sessions and finish the capstone.",
          careers: "AI-driven and tech-driven micro-ventures, digital marketing agency founder, affiliate and network marketer, drop-shipping and product subscription business owner",
        },
      ],
      location: ["Lusaka"],
      dates: [
        "Training runs between April and December 2027 in three intakes:",
        ["April to June 2027", "July to September 2027", "October to December 2027"],
        "Selected applicants will be told which intake they join.",
      ],
      eligibility: [
        "Be aged 18–40 years at the time of application",
        "Be a person with a disability",
        "Have access to a laptop, iPad, Android phone or iPhone",
        "Be available to attend the full training in your intake",
        "Show an interest in digital entrepreneurship",
        "Hold a diploma in any field",
      ],
    },
  },
  faqs: [
    whoCanApply("Zambia"),
    GENERAL_FAQS.multiplePathways,
    GENERAL_FAQS.onBehalf,
    familyMember("Zambia"),
    GENERAL_FAQS.successful,
    GENERAL_FAQS.defer,
    tuitionFees("Zambia", "fkalusa@sightsavers.org"),
    GENERAL_FAQS.provides,
    {
      ...GENERAL_FAQS.device,
      answerByPathway: {
        VIRTUAL_ACADEMY: [
          "The virtual academy is mainly online, so you need regular access to a laptop, iPad, Android phone or iPhone and an internet connection for the whole course.",
          "We cannot guarantee to provide a device or internet access. If you do not have them yet, you are welcome to apply in a later intake once you do. You could also look at the physical academy, where you learn in the computer labs at the training centre.",
        ],
      },
    },
    GENERAL_FAQS.certificate,
    {
      question: "Where will the training take place?",
      answer: [[
        "Physical academy: University of Zambia, Great East Road Campus, Lusaka, and Zambia University College of Technology, Ndola",
        "Virtual academy: mainly online, with one face-to-face day a month in the Lusaka area (Data Analytics) or the Copperbelt (Digital Marketing)",
        "Digital Entrepreneurship: Lusaka, with face-to-face sessions two days a week and online sessions one day a week",
      ]],
    },
    {
      question: "How long does the training last?",
      answer: [
        [
          "Physical academy: April to December 2027",
          "Virtual academy: four months, in intakes from April to July 2027 or October 2027 to January 2028",
          "Digital Entrepreneurship: three-month intakes from April to June, July to September or October to December 2027",
        ],
        "The physical academy is followed by internship and employment preparation activities.",
      ],
    },
  ],
};

export const COUNTRY_PATHWAY_CONTENT = {
  Ghana: GHANA,
  Kenya: KENYA,
  Nigeria: NIGERIA,
  Zambia: ZAMBIA,
};
