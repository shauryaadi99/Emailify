const { generateEmailData } = require("./ai");

async function main() {
    try {
        const result = await generateEmailData("Zomato");

        console.log("\n==============================");
        console.log("GENERATED EMAIL DATA");
        console.log("==============================");

        console.log("\nSubject:");
        console.log(result.subject);

        console.log("\nPersonalization:");
        console.log(result.personalization);

    } catch (error) {
        console.error("\nAI ERROR:");
        console.error(error.message);
    }
}

main();