// EIP-3009 TransferWithAuthorization signing for USDC on Arc.
// Mirrors the exact scheme Circle Nanopayments uses under the hood.
//
// References:
//   - EIP-3009: https://eips.ethereum.org/EIPS/eip-3009
//   - Arc USDC (native system contract): 0x3600000000000000000000000000000000000000
//   - Arc testnet chain id: 5042002

import { Wallet, TypedDataEncoder, randomBytes, hexlify, getBytes, Signature } from "ethers";

const DOMAIN_NAME = "USD Coin";
const DOMAIN_VERSION = "2";

const TYPES = {
  TransferWithAuthorization: [
    { name: "from",         type: "address" },
    { name: "to",           type: "address" },
    { name: "value",        type: "uint256" },
    { name: "validAfter",   type: "uint256" },
    { name: "validBefore",  type: "uint256" },
    { name: "nonce",        type: "bytes32" },
  ],
};

export function buildDomain({ chainId, usdcAddress }) {
  return {
    name: DOMAIN_NAME,
    version: DOMAIN_VERSION,
    chainId,
    verifyingContract: usdcAddress,
  };
}

export function newNonce() {
  return hexlify(randomBytes(32));
}

/**
 * Sign a TransferWithAuthorization.
 * @param {Wallet} wallet  ethers Wallet
 * @param {object} params  { from, to, value (bigint), validAfter, validBefore, nonce, chainId, usdcAddress }
 * @returns {object} { authorization, signature }
 */
export async function signTransferWithAuthorization(wallet, params) {
  const domain = buildDomain(params);
  const message = {
    from:        params.from,
    to:          params.to,
    value:       params.value.toString(),
    validAfter:  params.validAfter,
    validBefore: params.validBefore,
    nonce:       params.nonce,
  };
  const signature = await wallet.signTypedData(domain, TYPES, message);
  return { authorization: message, signature };
}

/**
 * Recover the signer address from a signed authorization.
 * Used by the facilitator's /verify endpoint.
 */
export function recoverSigner({ authorization, signature, chainId, usdcAddress }) {
  const domain = buildDomain({ chainId, usdcAddress });
  const digest = TypedDataEncoder.hash(domain, TYPES, authorization);
  const sig = Signature.from(signature);
  return recoverAddressFromDigest(digest, sig);
}

// Internal — ethers v6
import { recoverAddress } from "ethers";
function recoverAddressFromDigest(digest, sig) {
  return recoverAddress(getBytes(digest), sig);
}
