const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  
  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Account balance:", (await hre.ethers.provider.getBalance(deployer.address)).toString());

  // 部署 MockERC20 代币
  const Token = await hre.ethers.getContractFactory("MockERC20");
  const token = await Token.deploy("Test Token", "TEST", 18, hre.ethers.parseEther("1000000"));
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("MockERC20 deployed to:", tokenAddress);

  // 部署 Exchange 合约
  const Exchange = await hre.ethers.getContractFactory("Exchange");
  const exchange = await Exchange.deploy(deployer.address);
  await exchange.waitForDeployment();
  const exchangeAddress = await exchange.getAddress();
  console.log("Exchange deployed to:", exchangeAddress);

  // 将部署信息保存到文件
  const fs = require("fs");
  const deployments = {
    network: hre.network.name,
    timestamp: new Date().toISOString(),
    deployer: deployer.address,
    contracts: {
      MockERC20: tokenAddress,
      Exchange: exchangeAddress
    }
  };

  fs.writeFileSync(
    "./deployments/latest.json",
    JSON.stringify(deployments, null, 2)
  );
  console.log("Deployment info saved to ./deployments/latest.json");

  // 等待一段时间后验证（可选）
  console.log("\nVerifying contracts on Etherscan...");
  try {
    await hre.run("verify:verify", {
      address: tokenAddress,
      constructorArguments: ["Test Token", "TEST", 18, hre.ethers.parseEther("1000000")],
    });
    console.log("Token verified");

    await hre.run("verify:verify", {
      address: exchangeAddress,
      constructorArguments: [deployer.address],
    });
    console.log("Exchange verified");
  } catch (error) {
    console.log("Verification failed:", error.message);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
